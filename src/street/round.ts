import { atan2, cos, hypot, sin } from './exact.ts';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { ARENA, CELL, CURB, curbPath, height, solidStones, STONE_SCALE, stoneShape } from './field.ts';

/**
 * Regras e física de uma rodada. Posições em cm, como na cena.
 * O Rapier trabalha em decímetros (gravidade e velocidades na mesma escala): em metros, uma burquinha
 * de 9 mm fica perto das tolerâncias do solver e atravessa os alvos.
 */
export type Vec = { x: number; y: number; z: number };
export type Ring = { x: number; z: number; radius: number };
export type Hit = { type: 'glass' | 'dirt'; speed: number } | { type: 'stone'; speed: number } | { type: 'goal'; id: number; count: number };
/** heavy, glide: ver Tuning; só a jogadeira rival foge do comum. */
export type Target = { x: number; z: number; radius: number; heavy?: number; glide?: number };
/** Força (m/s na menor e na maior carga), freio da terra (m/s²) e peso da jogadeira em relação a uma burquinha igual e quanto o meio-fio devolve. Da jogadeira escolhida (shooters.ts): `glide` multiplica o freio só dela e `effect`, a curva e o recuo. */
export type Tuning = { slow: number; fast: number; roll: number; heavy: number; curb: number; glide?: number; effect?: number };
/**
 * Escolhido por varredura (checks/street-balance.test.ts). Era 9,5 m/s até 25/12: Vinicius achou o forte forte demais.
 */
export const TUNING: Tuning = { slow: .85, fast: 8, roll: 2.5, heavy: 1, curb: .5 };
/** Abaixo de 1, a velocidade cresce mais no começo da barra do que no fim: o teco médio já serve, e o forte acrescenta pouco. */
function easePower(k: number) {
  if (k === 0 || k === 1) return k;
  let lo = 0, hi = 1;
  for (let n = 0; n < 60; n++) { const m = (lo + hi) / 2, q = m * m; if (q * q * m < k) lo = m; else hi = m; }
  const r = (lo + hi) / 2, q = r * r; return q * q;
}
/** Raio (cm) da jogadeira em jogo e dos três tamanhos de burquinha, com a chance de cada um. */
export const SHOOTER_RADIUS = 1.5, SIZES = [{ radius: 1.1, chance: .3 }, { radius: 1.5, chance: .55 }, { radius: 2.25, chance: .15 }];
export const TICK = 1 / 240;
/** De pé: altura (cm) da mão acima da pegada no chão, distância (cm) onde a burquinha cai na menor e na maior força, e tempo de voo (s): o menor e o que cresce por metro. */
export const STAND = { hand: 76, near: 25, far: 240, time: .09, longer: .085 };
/**
 * O jeito de segurar dá um efeito à jogadeira, até ela bater em algo. `reto`: rola e segue em frente. `volta`: escorrega girando
 * para trás e recua depois do choque. `esquerda`/`direita`: o caminho entorta. São rotações de verdade com o efeito exagerado e
 * regular, para dar para aprender: a curva é o mesmo arco com qualquer força.
 */
export type Effect = 'reto' | 'volta' | 'esquerda' | 'direita';
/** back: rotação para trás (m/s na superfície); slip: atrito enquanto escorrega; keep: fração do embalo que sobra no choque; pull: recuo (m/s); bend: curvatura (1/cm); fast: força máxima (m/s) de cada um. */
export const EFFECT = { back: 2.6, slip: .03, keep: .25, pull: 1.7, bend: .0014, fast: { reto: 8, volta: 8, curva: 8 } };
/** Massa (kg) por cm³ de raio ao cubo: todas são do mesmo vidro, então o peso acompanha o tamanho. */
const GLASS = .0105;
/** Unidades do Rapier por metro, e centímetros por unidade. */
const M = 10, CM = 10;

export function dice(seed: number) {
  let s = seed >>> 0;
  const next = () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, s | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return Object.assign(next, { save: () => s, load: (state: number) => { s = state >>> 0; } });
}
export function drawSize(random: () => number) { let u = random(); return (SIZES.find(z => (u -= z.chance) < 0) ?? SIZES[1]).radius; }
/** Sorteio repetível: a mesma semente dá os mesmos tamanhos e posições. */
export function deal(seed: number, count: number, ring: Ring): Target[] { const random = dice(seed); return scatter(random, Array.from({ length: count }, () => drawSize(random)), ring); }
/** Lugares livres dentro do círculo para burquinhas destes raios, longe das que já estão no chão. */
export function scatter(random: () => number, radii: number[], ring: Ring, taken: Target[] = []): Target[] {
  const list: Target[] = [];
  for (let tries = 0; list.length < radii.length; tries++) {
    const a = random() * Math.PI * 2, d = ring.radius * Math.min(.85, .5 + tries / 2000) * Math.sqrt(random()), radius = radii[list.length], t = { x: ring.x + cos(a) * d, z: ring.z + sin(a) * d, radius };
    if ([...taken, ...list].every(o => hypot(o.x - t.x, o.z - t.z) > o.radius + radius + .6) && solidStones.every(o => hypot(o.x - t.x, o.z - t.z) > o.size + radius)) list.push(t);
  }
  return list;
}

/** Colisores fixos: matriz de alturas, pedras e meio-fio. Devolve os que fazem barulho ao bater. */
function terrain(world: RAPIER.World, bounce: number) {
  const hard = new Set<number>();
  const least = RAPIER.CoefficientCombineRule.Min, columns = Math.ceil((ARENA.halfX * 2 + 20) / CELL), rows = Math.ceil((ARENA.halfZ * 2 + 20) / CELL), w = columns * CELL, d = rows * CELL;
  const heights = new Float32Array((rows + 1) * (columns + 1));
  for (let j = 0; j <= columns; j++) for (let i = 0; i <= rows; i++) heights[i + j * (rows + 1)] = height(ARENA.x + j * CELL - w / 2, ARENA.z + i * CELL - d / 2) / CM;
  world.createCollider(RAPIER.ColliderDesc.heightfield(rows, columns, heights, { x: w / CM, y: 1, z: d / CM }, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(ARENA.x / CM, 0, ARENA.z / CM).setFriction(.6).setRestitution(.18).setRestitutionCombineRule(least));
  for (const s of solidStones) {
    const hull = new Float32Array(BALL.flatMap(([x, y, z]) => stoneShape(x, y, z).map((v, k) => v * STONE_SCALE[k] * s.size / CM))), stone = RAPIER.ColliderDesc.convexHull(hull);
    if (stone) hard.add(world.createCollider(stone.setTranslation(s.x / CM, s.y / CM, s.z / CM).setRotation(quaternion(...s.turn)).setFriction(.5).setRestitution(.3).setRestitutionCombineRule(least)).handle);
  }
  // O colisor é bem mais alto que o desenho: nem uma burquinha que saltou passa por cima.
  const path = curbPath(), tall = 600, half = CURB.width / 2;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = hypot(b.x - a.x, b.z - a.z); if (l < .01) continue; const nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
    hard.add(world.createCollider(RAPIER.ColliderDesc.cuboid((l / 2 + .6) / CM, tall / 2 / CM, half / CM).setTranslation(((a.x + b.x) / 2 + nx * half) / CM, (tall / 2 - 5) / CM, ((a.z + b.z) / 2 + nz * half) / CM).setRotation(quaternion(0, -atan2(b.z - a.z, b.x - a.x), 0)).setFriction(.25).setRestitution(bounce).setRestitutionCombineRule(least)).handle);
  }
  return hard;
}
const built = new Map<number, { bytes: Uint8Array; hard: Set<number> }>();
/**
 * Mundo novo com a rua pronta. Montar a rua custa dezenas de milissegundos, então isso acontece uma vez só e cada teco
 * parte de uma cópia: mesmo estado inicial, mesmo resultado.
 */
export function street(bounce = TUNING.curb): { world: RAPIER.World; hard: Set<number>; bounce: number } {
  if (spare && spare.bounce === bounce) { const ready = spare; spare = undefined; return ready; }
  let base = built.get(bounce);
  if (!base) { const world = new RAPIER.World({ x: 0, y: -9.81 * M, z: 0 }); world.timestep = TICK; const hard = terrain(world, bounce); world.step(); built.set(bounce, base = { bytes: world.takeSnapshot(), hard }); world.free(); }
  const world = RAPIER.World.restoreSnapshot(base.bytes); world.timestep = TICK;
  // A cada passo o Rapier confere todos os colisores à procura de corpos moles, que aqui não existem: era cerca de um terço do custo. O resultado não muda.
  Object.assign(world, { mapNewSoftBodies() {} }); return { world, hard: base.hard, bounce };
}
let spare: ReturnType<typeof street> | undefined;
/** Deixa pronta a cópia do próximo teco enquanto a cena está parada: na hora de soltar não há nada a montar. */
export function prepare() { spare ??= street(); }
/** Pontos espalhados por igual na esfera unitária (espiral de Fibonacci). */
const BALL = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i + .5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [cos(a) * r, y, sin(a) * r] as const; });
/** Rotação na ordem XYZ, a mesma do Three.js. */
function quaternion(x: number, y: number, z: number) {
  const c1 = cos(x / 2), c2 = cos(y / 2), c3 = cos(z / 2), s1 = sin(x / 2), s2 = sin(y / 2), s3 = sin(z / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 };
}

/** Altura (cm) do centro da burquinha na pegada, com a mão apoiada no chão. */
export const GRIP = 4.4;
/**
 * Física de um teco. O corpo 0 é a jogadeira; os demais são as outras bolinhas da área (a jogadeira rival inclusive),
 * na ordem recebida. As regras ficam em match.ts.
 */
export class Round {
  readonly world: RAPIER.World;
  readonly bodies: RAPIER.RigidBody[] = [];
  readonly out: boolean[] = [];
  readonly hits: Hit[] = [];
  readonly radii: number[]; readonly start: Vec; readonly ring: Ring; readonly tuning: Tuning;
  /** Bolinhas tocadas diretamente pela jogadeira. */
  readonly touched = new Set<number>();
  count = 0; running = false; ticks = 0;
  /** Quanto a terra freia cada uma, em relação a uma burquinha comum. */
  private glide: number[]; private strength: number;
  private quiet: number[] = [];
  private queue = new RAPIER.EventQueue(true);
  private handles = new Map<number, number>();
  private speeds: number[] = [];
  private hard: Set<number>;
  private effect: Effect = 'reto';
  /** O efeito ainda vale: a jogadeira não bateu em nada. */
  private live = false;
  private way = { x: 0, z: -1 };

  constructor(start: Vec, shooterRadius: number, targets: Target[], ring: Ring, tuning = TUNING) {
    this.start = start; this.radii = [shooterRadius, ...targets.map(t => t.radius)]; this.ring = ring; this.tuning = tuning; this.glide = [tuning.glide ?? 1, ...targets.map(t => t.glide ?? 1)]; this.strength = tuning.effect ?? 1;
    ({ world: this.world, hard: this.hard } = street(tuning.curb));
    const make = (p: Vec, r: number, mass: number) => {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x / CM, p.y / CM, p.z / CM).setCcdEnabled(true));
      const c = this.world.createCollider(RAPIER.ColliderDesc.ball(r / CM).setMass(mass).setFriction(.3).setRestitution(.86).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
      this.handles.set(c.handle, this.bodies.length); this.bodies.push(body); this.out.push(false); this.quiet.push(0); this.speeds.push(0);
    };
    const cfg = this.world.integrationParameters; cfg.numSolverIterations = 6; cfg.maxCcdSubsteps = 4;
    make(start, shooterRadius, GLASS * (shooterRadius * shooterRadius * shooterRadius) * tuning.heavy);
    for (const t of targets) make({ x: t.x, y: height(t.x, t.z) + t.radius, z: t.z }, t.radius, GLASS * (t.radius * t.radius * t.radius) * (t.heavy ?? 1));
    this.world.step(); // registra os colisores antes de adormecer os alvos
    this.bodies[0].setEnabled(false); for (const b of this.bodies.slice(1)) b.sleep();
  }
  position(i: number): Vec { const p = this.bodies[i].translation(); return { x: p.x * CM, y: p.y * CM, z: p.z * CM }; }
  radius(i: number) { return this.radii[i]; }
  /** Altura (dm) do centro de uma burquinha apoiada neste ponto. */
  private floor(i: number, p: { x: number; z: number }) { return (height(p.x * CM, p.z * CM) + this.radii[i]) / CM; }
  /** Velocidade horizontal em m/s. */
  speed(i: number) { const b = this.bodies[i]; if (!b.isEnabled()) return 0; const v = b.linvel(); return hypot(v.x, v.z) / M; }
  get remaining() { return this.out.slice(1).filter(o => !o).length; }

  /** angle: 0 = -z, positivo para a direita. standing: jogado de pé, a força é a distância da queda. */
  fire(from: Vec, angle: number, power: number, standing = false, effect: Effect = 'reto') {
    if (this.running) return false; this.effect = effect; this.live = effect !== 'reto'; this.way = { x: sin(angle), z: -cos(angle) };
    const { slow } = this.tuning, fast = Math.min(this.tuning.fast, EFFECT.fast[effect === 'reto' || effect === 'volta' ? effect : 'curva']), k = Math.max(0, Math.min(1, power)), reach = (STAND.near + (STAND.far - STAND.near) * k) / 100, flight = STAND.time + STAND.longer * reach, v = (standing ? reach / flight : slow + (fast - slow) * easePower(k)) * M, b = this.bodies[0], r = this.radii[0] / CM;
    b.setEnabled(true); b.setTranslation({ x: from.x / CM, y: from.y / CM, z: from.z / CM }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    // Com a mão elevada o teco sai inclinado para baixo, para tocar o chão à mesma distância de um teco rasteiro.
    const usual = (GRIP - this.radii[0]) / 100, drop = (from.y - height(from.x, from.z) - this.radii[0]) / 100, dip = standing ? drop / flight - 9.81 * flight / 2 : .12 + Math.max(0, drop - usual) / Math.sqrt(2 * usual / 9.81);
    b.setLinvel({ x: sin(angle) * v, y: -dip * M, z: -cos(angle) * v }, true);
    const spin = standing ? .15 : .8; b.setAngvel({ x: -cos(angle) * v / r * spin, y: 0, z: -sin(angle) * v / r * spin }, true);
    if (effect === 'volta') { const w = EFFECT.back * M / r, c = b.collider(0); b.setAngvel({ x: cos(angle) * w, y: 0, z: sin(angle) * w }, true); c.setFriction(EFFECT.slip); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min); }
    this.count = 0; this.touched.clear(); this.running = true; this.ticks = 0; this.quiet.fill(0); return true;
  }
  step() {
    if (!this.running) return;
    this.ticks++;
    this.bodies.forEach((b, i) => {
      if (!b.isEnabled() || b.isSleeping()) { this.speeds[i] = 0; return; }
      const p = b.translation(), v = b.linvel(), w = b.angvel(), s = hypot(v.x, v.z);
      this.speeds[i] = hypot(v.x, v.y, v.z) / M;
      if (!i && this.live && this.effect !== 'volta' && s > .3 * M) { // curva: a direção gira conforme o caminho andado
        const turn = EFFECT.bend * this.strength * s * CM * TICK * (this.effect === 'direita' ? 1 : -1), c = 1 - turn * turn / 2, n = turn; [v.x, v.z] = [v.x * c - v.z * n, v.x * n + v.z * c]; b.setLinvel(v, true);
      }
      if (p.y - this.floor(i, p) < .015 && s > 1e-4) { // resistência da terra ao rolamento
        const k = Math.max(0, 1 - this.tuning.roll * this.glide[i] * M * TICK / s);
        b.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true); if (i || !this.live || this.effect !== 'volta') b.setAngvel({ x: w.x * k, y: w.y * .995, z: w.z * k }, true);
      }
    });
    this.world.step(this.queue);
    // Uma burquinha prensada por outra pode afundar vários milímetros num só passo; volta à superfície sem ganhar impulso.
    this.bodies.forEach((b, i) => {
      if (!b.isEnabled() || b.isSleeping()) return; const p = b.translation(), floor = this.floor(i, p);
      if (p.y < floor - .01) { const v = b.linvel(); b.setTranslation({ x: p.x, y: floor - .005, z: p.z }, true); if (v.y < 0) b.setLinvel({ x: v.x, y: 0, z: v.z }, true); }
    });
    this.queue.drainCollisionEvents((a, b, started) => {
      const i = this.handles.get(a), j = this.handles.get(b); if (!started) return;
      if (this.live && (i === 0 || j === 0) && (i !== undefined && j !== undefined || this.hard.has(i === undefined ? a : b))) this.strike(i !== undefined && j !== undefined);
      if (i === undefined || j === undefined) { const k = i ?? j, speed = k === undefined ? 0 : this.speeds[k]; if (speed > .25 && this.hard.has(i === undefined ? a : b)) this.hits.push({ type: 'stone', speed }); else if (speed > 2 && this.ticks > 60) this.hits.push({ type: 'dirt', speed }); return; }
      if (!i || !j) this.touched.add(i + j);
      const speed = Math.max(this.speeds[i], this.speeds[j]); if (speed > .04) this.hits.push({ type: 'glass', speed });
    });
    let still = true;
    this.bodies.forEach((b, i) => {
      if (!b.isEnabled()) return;
      const p = b.translation(), v = b.linvel(), x = p.x * CM, z = p.z * CM;
      if (i && !this.out[i] && hypot(x - this.ring.x, z - this.ring.z) > this.ring.radius + this.radii[i]) {
        this.out[i] = true; this.hits.push({ type: 'goal', id: i, count: ++this.count });
      }
      if (b.isSleeping()) return;
      this.quiet[i] = hypot(v.x, v.y, v.z) < .018 * M ? this.quiet[i] + 1 : 0;
      if (this.quiet[i] > 16) { b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.sleep(); } else still = false;
    });
    if (still || this.ticks > 240 * 12) this.running = false;
  }
  /** Bateu: o efeito acaba. Na `volta`, contra outra burquinha, a jogadeira perde o embalo e recua por onde veio. */
  private strike(glass: boolean) {
    this.live = false; if (this.effect !== 'volta') return; const b = this.bodies[0], c = b.collider(0), v = b.linvel(), r = this.radii[0] / CM; c.setFriction(.3); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average); if (!glass) return;
    const pull = EFFECT.pull * this.strength * M, x = v.x * EFFECT.keep - this.way.x * pull, z = v.z * EFFECT.keep - this.way.z * pull; b.setLinvel({ x, y: Math.min(v.y, 0), z }, true); b.setAngvel({ x: z / r, y: 0, z: -x / r }, true);
  }
  /** Direção do meio do círculo: a mira parte daqui e o jogador escolhe o alvo. */
  center(from: Vec) { return atan2(this.ring.x - from.x, from.z - this.ring.z); }
  /** Direção do alvo restante mais próximo. */
  aim(from: Vec) {
    let best = Infinity, angle = 0;
    for (let i = 1; i < this.bodies.length; i++) { if (this.out[i]) continue; const p = this.position(i), d = hypot(p.x - from.x, p.z - from.z); if (d < best) { best = d; angle = atan2(p.x - from.x, from.z - p.z); } }
    return angle;
  }
  free() { this.queue.free(); this.world.free(); }
}
