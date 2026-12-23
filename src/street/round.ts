import RAPIER from '@dimforge/rapier3d-deterministic-compat';

/**
 * Regras e física de uma rodada. Posições em cm, como na cena.
 * O Rapier trabalha em decímetros (gravidade e velocidades na mesma escala): em metros, uma burquinha
 * de 9 mm fica perto das tolerâncias do solver e atravessa os alvos.
 */
export type Vec = { x: number; y: number; z: number };
export type Ring = { x: number; z: number; radius: number };
export type Hit = { type: 'glass'; speed: number } | { type: 'goal'; id: number; combo: number };
export const SHOTS = 5, TICK = 1 / 240;
const ROLL = 1.12, SHOOTER_MASS = .009, TARGET_MASS = .013, LIMIT = 190;
/** Unidades do Rapier por metro, e centímetros por unidade. */
const M = 10, CM = 10;

export class Round {
  readonly world: RAPIER.World;
  readonly bodies: RAPIER.RigidBody[] = [];
  readonly out: boolean[] = [];
  readonly hits: Hit[] = [];
  readonly targetRadius: number; readonly shooterRadius: number; readonly start: Vec; readonly ring: Ring;
  shots = 0; points = 0; combo = 0; running = false; ticks = 0;
  private quiet: number[] = [];
  private queue = new RAPIER.EventQueue(true);
  private handles = new Map<number, number>();
  private speeds: number[] = [];

  constructor(start: Vec, shooterRadius: number, targets: { x: number; z: number }[], targetRadius: number, ring: Ring) {
    this.start = start; this.shooterRadius = shooterRadius; this.targetRadius = targetRadius; this.ring = ring;
    this.world = new RAPIER.World({ x: 0, y: -9.81 * M, z: 0 }); this.world.timestep = TICK;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(60, 2, 60).setTranslation(0, -2, 0).setFriction(.6).setRestitution(.18).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min));
    const make = (p: Vec, r: number, mass: number) => {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x / CM, p.y / CM, p.z / CM).setCcdEnabled(true));
      const c = this.world.createCollider(RAPIER.ColliderDesc.ball(r / CM).setMass(mass).setFriction(.3).setRestitution(.86).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
      this.handles.set(c.handle, this.bodies.length); this.bodies.push(body); this.out.push(false); this.quiet.push(0); this.speeds.push(0);
    };
    const cfg = this.world.integrationParameters; cfg.numSolverIterations = 6; cfg.maxCcdSubsteps = 4;
    make(start, shooterRadius, SHOOTER_MASS);
    for (const t of targets) make({ x: t.x, y: targetRadius, z: t.z }, targetRadius, TARGET_MASS);
    this.world.step(); // registra os colisores antes de adormecer os alvos
    this.bodies[0].setEnabled(false); for (const b of this.bodies.slice(1)) b.sleep();
  }
  position(i: number): Vec { const p = this.bodies[i].translation(); return { x: p.x * CM, y: p.y * CM, z: p.z * CM }; }
  radius(i: number) { return i ? this.targetRadius : this.shooterRadius; }
  /** Velocidade horizontal em m/s. */
  speed(i: number) { const b = this.bodies[i]; if (!b.isEnabled()) return 0; const v = b.linvel(); return Math.hypot(v.x, v.z) / M; }
  get remaining() { return this.out.slice(1).filter(o => !o).length; }
  get over() { return !this.running && (this.shots >= SHOTS || this.remaining === 0); }

  /** angle: 0 = -z, positivo para a direita. */
  fire(from: Vec, angle: number, power: number) {
    if (this.running || this.over) return false;
    const v = (.85 + 2.6 * Math.max(0, Math.min(1, power))) * M, b = this.bodies[0], r = this.shooterRadius / CM;
    b.setEnabled(true); b.setTranslation({ x: from.x / CM, y: from.y / CM, z: from.z / CM }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    b.setLinvel({ x: Math.sin(angle) * v, y: -.12 * M, z: -Math.cos(angle) * v }, true);
    b.setAngvel({ x: -Math.cos(angle) * v / r * .8, y: 0, z: -Math.sin(angle) * v / r * .8 }, true);
    this.shots++; this.combo = 0; this.running = true; this.ticks = 0; this.quiet.fill(0); return true;
  }
  step() {
    if (!this.running) return;
    this.ticks++;
    this.bodies.forEach((b, i) => {
      if (!b.isEnabled() || b.isSleeping()) { this.speeds[i] = 0; return; }
      const p = b.translation(), v = b.linvel(), w = b.angvel(), s = Math.hypot(v.x, v.z);
      this.speeds[i] = Math.hypot(v.x, v.y, v.z) / M;
      if (p.y - this.radius(i) / CM < .015 && s > 1e-4) { // resistência da terra ao rolamento
        const k = Math.max(0, 1 - ROLL * M * TICK / s);
        b.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true); b.setAngvel({ x: w.x * k, y: w.y * .995, z: w.z * k }, true);
      }
    });
    this.world.step(this.queue);
    this.queue.drainCollisionEvents((a, b, started) => {
      const i = this.handles.get(a), j = this.handles.get(b); if (!started || i === undefined || j === undefined) return;
      const speed = Math.max(this.speeds[i], this.speeds[j]); if (speed > .04) this.hits.push({ type: 'glass', speed });
    });
    let still = true;
    this.bodies.forEach((b, i) => {
      if (!b.isEnabled()) return;
      const p = b.translation(), v = b.linvel(), x = p.x * CM, z = p.z * CM;
      if (i && !this.out[i] && Math.hypot(x - this.ring.x, z - this.ring.z) > this.ring.radius + this.targetRadius) {
        this.out[i] = true; this.combo++; this.points += this.combo * 100; this.hits.push({ type: 'goal', id: i, combo: this.combo });
      }
      if (Math.abs(x) > LIMIT || z < -LIMIT || z > 60) { b.setEnabled(false); return; }
      if (b.isSleeping()) return;
      this.quiet[i] = Math.hypot(v.x, v.y, v.z) < .018 * M ? this.quiet[i] + 1 : 0;
      if (this.quiet[i] > 16) { b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.sleep(); } else still = false;
    });
    if (still || this.ticks > 240 * 12) this.running = false;
  }
  /**
   * Próximo ponto de jogo: onde a burquinha parou, se houver alvo à frente e espaço para a mão;
   * caso contrário, volta à marca inicial. Alvos já retirados saem da área.
   */
  next(): Vec {
    this.bodies.forEach((b, i) => { if (i && this.out[i]) b.setEnabled(false); });
    const s = this.bodies[0], p = this.position(0), alive = s.isEnabled();
    s.setEnabled(false);
    let front = -Infinity; for (let i = 1; i < this.bodies.length; i++) if (!this.out[i]) front = Math.max(front, this.position(i).z);
    const valid = alive && p.z > front + this.targetRadius + 9 && p.z <= this.start.z + 12 && Math.abs(p.x) < 42;
    return valid ? { x: p.x, y: this.start.y, z: p.z } : { ...this.start };
  }
  /** Direção do alvo restante mais próximo. */
  aim(from: Vec) {
    let best = Infinity, angle = 0;
    for (let i = 1; i < this.bodies.length; i++) { if (this.out[i]) continue; const p = this.position(i), d = Math.hypot(p.x - from.x, p.z - from.z); if (d < best && p.z < from.z) { best = d; angle = Math.atan2(p.x - from.x, from.z - p.z); } }
    return angle;
  }
  free() { this.queue.free(); this.world.free(); }
}
