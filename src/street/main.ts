import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { bakeAll } from './bake.ts';
import { done, fail, workshop } from './boot.ts';
import { environment, shared, SUN, useBaked } from './light.ts';
import { createGround } from './ground.ts';
import { createMarble, type Glass } from './marble.ts';
import { Pull } from './gesture.ts';
import { ARM_AXIS, type Grip, gripCenter, shooterRadius, StreetHand, WRIST_AT } from './hand.ts';
import { height, RING, TOWN } from './field.ts';
import { AID, MOST, Match, type Outcome, type Shot, type Snapshot } from './match.ts';
import { outfits, SUPREMAS } from './shooters.ts';
import { createPicker } from './cards.ts';
import { duo } from './duo.ts';
import { openOwner } from './owner.ts';
import { change, FIRST, purseOf } from './purse.ts';
import { namesOf, recall, remember, STARTERS, type Profile } from './profile.ts';
import { nailMaterial, skinMaterial } from './skin.ts';
import { createScenery } from './scenery.ts';
import { createProps } from './props.ts';
import { GRIP, STAND, prepare, TICK, type Round, EFFECT, type Effect } from './round.ts';
import { calm, FULL, sway } from './nerve.ts';
import * as sound from './sound.ts';
import * as music from './music.ts';
import { causticMap, Dust, LOOK, punch, Spark, spring, sunShafts, Trail } from './fx.ts';
import { Marks, Motes } from './marks.ts';
import { on } from './fx-keys.ts';
import { createSpectatorLabels } from './spectator.ts';
import { createWatchCamera } from './watch.ts';
import { createOnline, type RoomState, type ServerMessage } from './online.ts';
import { VERSION } from './version.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), loading = $('loading'), query = new URLSearchParams(location.search);
loading.dataset.version=VERSION;
const LOCAL_PLAYERS = 2;
const LOOKS: Glass[] = [
  { tint: 0xffc61a, ribbon: 0xd42408, clear: .62, tilt: .95, wave: .34, glow: 1 },
  { tint: 0x1f9420, ribbon: 0xf3efd2, clear: .95, tilt: -.12, wave: .42, glow: .9 },
  { tint: 0x1a4ce0, ribbon: 0xf4f1ea, clear: .95, tilt: .05, wave: .36, glow: 1 },
  { tint: 0x8fbdf2, ribbon: 0xf6f3ec, second: 0x2c62c8, clear: .55, tilt: .42, wave: .30, glow: .75 },
  { tint: 0xe52412, ribbon: 0xf8e6da, clear: .85, tilt: .38, wave: .18, glow: 1 },
  { tint: 0xb9efb0, ribbon: 0x3cc824, second: 0xeaf6dc, clear: .50, tilt: .35, wave: .40, glow: .7 },
  { tint: 0x8a3fc4, ribbon: 0xf7e3ff, clear: .80, tilt: .60, wave: .30, glow: .85 },
];
const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0)));
/**
 * Olho de quem joga, medido a partir da burquinha na mão. Sem desvio lateral: olho, burquinha e alvo ficam no mesmo plano,
 * então a própria burquinha é a mira. Campo de visão vertical em graus, com o celular em pé e deitado, e ao armar o teco.
 */
/** Deitado a tela é baixa: olho mais perto do chão, para a mão e o círculo caberem juntos. */
const LOW = { eye: 36, back: 36, pitch: .39 }, LOW_WIDE = { eye: 28, back: 34, pitch: .34 }, HIGH = { eye: 128 - STAND.hand, back: 34, pitch: .645 }, FOV = { portrait: 60, landscape: 42, focus: .8 };
/** Gesto, em pixels: puxão mínimo (menos que isso desiste) e ganhos de giro em rad/px, livre e com o teco armado. */
/** Recuo do dedo (px) que dá força total: o menor, mesmo perto da borda de baixo. */
const SHORTEST = 64, TURN = .0035, FINE = .0009;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t: number) => t * t * (3 - 2 * t);

async function run() {
  // A física baixa e as mãos são esculpidas em paralelo. O menu não espera por elas; o botão Jogar, sim.
  const coarse = matchMedia('(pointer:coarse)').matches, grain = coarse ? .18 : .14, shop = workshop(grain), physics = RAPIER.init(); physics.catch(() => {});
  await nextFrame();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = LOOK.tone; renderer.toneMappingExposure = LOOK.exposure; if (on('caustica')) shared.tCaustic.value = causticMap();
  const scene = new THREE.Scene(), bakeLight = () => { useBaked(bakeAll(renderer, coarse ? 1024 : 2048)); scene.environment = environment(renderer); }; bakeLight(); scene.environmentIntensity = .55; scene.fog = new THREE.FogExp2('#e2b98a', .0003 / TOWN);
  const sun = new THREE.DirectionalLight(LOOK.sun, LOOK.power), shade = 34; sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -shade, right: shade, top: shade, bottom: -shade, near: 1, far: 220 });
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; sun.shadow.radius = 3; scene.add(sun, sun.target, new THREE.HemisphereLight('#ffe6c8', '#8a5636', .16));
  done('ground'); await nextFrame();
  scene.add(createGround(), createScenery(coarse)); if (on('rua')) scene.add(createProps(coarse));
  const dust = on('poeira') ? new Dust() : null; if (dust) scene.add(dust.mesh);
  const trail = on('rastro') ? new Trail() : null; if (trail) scene.add(trail.mesh); if (on('fachos')) scene.add(sunShafts());
  const marks = on('marca') ? new Marks() : null, motes = on('boia') ? new Motes() : null; if (marks) scene.add(marks.mesh); if (motes) scene.add(motes.mesh);
  /** Batida: `brake` é o que falta da câmera lenta curtinha do choque forte (o filme desacelera e volta, nunca para); `knock` balança a câmera de leve. Só na tela: a simulação anda nos mesmos passos. */
  const spark = on('batida') ? new Spark() : null, still = matchMedia('(prefers-reduced-motion:reduce)'); let brake = 0, braked = 0, knock = 0, knockAt = 0, aired = 0, flow = 0; if (spark) scene.add(spark.mesh);
  done('street'); await nextFrame();
  const skin = { fillDir: { value: new THREE.Vector3(-.50, .74, .45).normalize() }, armAxis: { value: ARM_AXIS }, wristAt: { value: WRIST_AT }, fillPower: { value: .25 } };
  const hand = new StreetHand(skinMaterial(skin), nailMaterial(skin), grain, false);
  /** Suporte: mão e câmera giram em torno do ponto de contato da burquinha. */
  const rig = new THREE.Group(), wrist = new THREE.Group(); hand.root.position.set(-gripCenter.x, 0, -gripCenter.z); wrist.add(hand.root); rig.add(wrist); scene.add(rig);
  let people: Profile[] = recall()?.people ?? STARTERS, NAMES = namesOf(people); const kit = () => people.map(p => p.shooter);
  /** Uma malha por jogadeira e depois uma por burquinha, na mesma numeração de `Match.ids`. */
  const balls = [...outfits(kit()).map(o => o.look), ...Array.from({ length: MOST * LOCAL_PLAYERS }, (_, i) => LOOKS[(i + 3 * Math.floor(i / MOST)) % LOOKS.length])].map(createMarble); balls.forEach(m => scene.add(m.mesh));
  const dots = Array.from({ length: 4 }, (_, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: i ? .96 : .6, toneMapped: false, fog: false, depthWrite: false })); scene.add(m); return m; });
  const camera = new THREE.PerspectiveCamera(FOV.landscape, 1, 2, 60000);
  // A placa de vídeo compila tudo de uma vez, em segundo plano se o aparelho deixar; a pele entra por uma malha de mentira
  const light = renderer.compileAsync(scene, camera); void renderer.compileAsync(hand.sketch(), camera, scene);
  // Um teco de ensaio, em fatias: o navegador compila a física agora, e não quando o jogador solta o primeiro
  const rehearsal = physics.then(async () => { prepare(); await nextFrame(); const m = new Match(1, 3, RING), r = m.fire(0, .6, false, false, 'reto', 0); for (let i = 1; i < 240 && r.running; i++) { r.step(); if (i % 24 === 0) await nextFrame(); } r.free(); prepare(); }); rehearsal.catch(() => {});
  await light; await nextFrame();

  /** aim…flick: na mão; sent: o teco foi para a sala e a burquinha espera a resposta na mão; fly: rolando; rest: parou; result: mostra o que aconteceu; pass: passa o celular; return: a mão volta. */
  type Phase = 'menu' | 'pass' | 'aim' | 'charge' | 'flick' | 'fly' | 'rest' | 'result' | 'return' | 'end' | 'watch' | 'sent';
  let seed = query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 1e9), match = new Match(seed, 3, RING, 2, AID, kit()), round: Round | undefined, last: Outcome | undefined;
  let phase: Phase = 'menu', resume: Phase | null = null, origin = { x: 0, y: 0, z: 0 };
  /** `angle` é onde o jogador mira; `shake` é o tremor somado agora. O teco sai na soma dos dois. */
  let shake = 0, firm = false, gentle = 1; /** ver AID em match.ts; calculado durante o estalo do dedão */ let lean = 0;
  /** Postura escolhida por cada um, e a transição entre elas: 0 agachado, 1 de pé. */
  let standing = Array<boolean>(5).fill(false), held: Effect[] = Array<Effect>(5).fill('reto'); let tip = ''; let tall = 0, tilt = 0, focus = 0, swing: { from: number; to: number; at: number } | null = null;
  /** Dedo na tela: girando o corpo ou puxando a mão. `cock` é quanto o dedão está armado. */
  let mode: 'look' | 'pull' = 'look', finger: Pull | undefined, cock = 0, notch = 0, snapping = 55;
  let help = false; try { help = localStorage.getItem('teco.ajuda') === '1'; } catch { /* sem armazenamento */ }
  let smooth = true, handSeen = true; const SLOW = .15;
  let angle = 0, press = 0, pressAngle = 0, downX = 0, downY = 0, power = 0, since = 0, before = 0, acc = 0, pointer: number | null = null, dirty = true, shadows = true, clearAt = 0, ratio = 1;
  /** Segundos de partida, fora o tira-início, o menu e o jogo minimizado. No zero, o teco da vez é o último. */
  const LIMIT = Number(query.get('tempo')) || 600; let left = LIMIT, called = false;
  const follow = new THREE.Vector3(), message = (text: string, ms = 1000) => { $('message').textContent = text; clearAt = performance.now() + ms; };
  const plural = (n: number) => `${n} ${n === 1 ? 'burquinha' : 'burquinhas'}`;
  const show = (id: 'menu' | 'pass' | 'end' | null) => { for (const c of ['menu', 'pass', 'end']) $(c).hidden = c !== id; };

  let network: RoomState | undefined, seqApplied = -1, localSeq = -1;
  let localChoices = !import.meta.env.VITE_SALA_URL || query.has('debug');
  let onlineDeadlineOffset=0, acceptedSeq=-1, stateSeq=-1; let correction:Snapshot|undefined;
  const mine=()=>!network || network.players[match.who]?.id===network.me;
  /** Jogadeira que a câmera segue. */
  let shooter = 0;
  /** Vejo de trás da minha mão, e não de cima como quem assiste: na minha vez e enquanto o meu teco rola. */
  const ownView=()=>!network || (phase==='fly'||phase==='rest'||phase==='result' ? network.players[shooter]?.id===network.me : phase!=='watch' && mine());
  /** O resultado do teco `localSeq` já apareceu inteiro nesta tela. A sala só abre a vez seguinte quando todos avisam. */
  let shown=true, sentSeq=-1;
  const confirmSeen=()=>{if(network&&shown&&localSeq>=0&&acceptedSeq===localSeq)online.send({type:'seen',seq:localSeq});};
  const seated=()=>!!network?.players.some(p=>p.id===network?.me);
  function hud() {
    dirty = true; const playing = phase !== 'menu' || !!resume;
    $('name').textContent = network ? (mine() && ownView() ? 'Sua vez' : 'Vez de '+NAMES[match.who]) : NAMES[match.who]; $('turn').dataset.player = String(match.who); match.rest.forEach((_,p)=> { $(`t${p}`).textContent = String(match.total(p)); });
    match.focus.forEach((v, p) => { const bar = $(`f${p}`); bar.setAttribute('aria-label', `Mão Firme: ${v} de ${FULL}`); [...bar.children].forEach((d, i) => d.classList.toggle('on', i < v)); });
    const spare = match.phase === 'play' ? match.limit(firm) : 1; $('force').style.setProperty('--limit', String(spare)); $('force').classList.toggle('tired', spare < .995);
    const offer = match.canFirm && (phase === 'aim' || phase === 'charge' || phase === 'flick' || phase === 'return'); if (!offer && phase !== 'fly') firm = false; $('firm').hidden = !offer; $('firm').setAttribute('aria-pressed', String(firm)); $('force').classList.toggle('firm', firm);
    document.body.classList.toggle('online', !!network); if (!network === ($('clock').parentElement === $('turn'))) network ? $('turn').append($('clock')) : $('points').insertBefore($('clock'), $('points').querySelectorAll('.side')[1]); document.body.classList.toggle('spectating', !ownView()); document.body.classList.toggle('idle', !playing); const ready = phase === 'aim'; document.body.classList.toggle('ready', ready); document.body.classList.toggle('pulling', phase === 'charge'); coach();
    $('low').setAttribute('aria-pressed', String(!standing[match.who])); $('high').setAttribute('aria-pressed', String(standing[match.who]));
    const now = held[match.who]; document.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach(b => { const curve = b.dataset.hold === 'curva', on = curve ? now === 'esquerda' || now === 'direita' : b.dataset.hold === now; b.setAttribute('aria-pressed', String(on)); if (curve) { b.textContent = on ? now === 'esquerda' ? '← Curva' : 'Curva →' : 'Curva'; b.setAttribute('aria-label', on ? `Curva para a ${now}` : 'Curva'); } });
    Object.assign(loading.dataset, { phase, who: String(match.who), stage: match.phase, shots: String(match.log.length), ring: String(match.inRing.length), totals: `${match.total(0)}-${match.total(1)}`, last: last?.kind ?? '' });
  }
  /** Estalinhos ao armar, um a cada quarto da força, mais agudos perto do fim. */
  function click() { const n = Math.floor(power * 4 + .001); if (n > notch) sound.cock(n / 4); if (n > notch || power * 4 < notch - .12) notch = n; }
  /** O que a mão alcança agora: puxar além disso não dá mais força. */
  const within = (p: number) => Math.min(p, match.limit(firm));
  function gauge() { $('power').style.transform = `scaleX(${power})`; $('power').parentElement!.setAttribute('aria-valuenow', String(Math.round(power * 100))); }
  /** Texto de ajuda: o gesto nas primeiras jogadas, e como desistir enquanto a mão está presa. */
  function coach() {
    const text = phase === 'charge' ? (power ? '' : 'Puxe para trás · volte devagar para desistir') : phase === 'aim' && tip ? tip : phase === 'aim' && match.log.length < 4 ? 'Puxe a mão para trás e solte · arraste o chão para virar' : phase === 'aim' && match.phase === 'play' && match.limit(firm) < .9 ? 'Mão cansada: teco fraco descansa' : '';
    if ($('hint').textContent !== text) $('hint').textContent = text;
  }
  const facing = (p: { x: number; z: number }) => { const s = match.spot(); return Math.atan2(p.x - s.x, s.z - p.z); };
  /** Coloca a mão e a câmera atrás da jogadeira da vez, voltadas para o meio do círculo. */
  function turn() { angle = facing(RING); power = 0; shake = 0; tilt = 0; focus = 0; swing = null; firm = false; tip = ''; pointer = null; hand.hold(gripOf(held[match.who])); tall = +standing[match.who]; shadows = true; follow.z = 0; gauge(); raise(); adapt(); }
  const gripOf = (e: Effect): Grip => e === 'reto' || e === 'volta' ? e : 'curva';
  /** As mãos chegam da oficina, ou são montadas aqui aos poucos se ela falhou. Nunca entram durante a puxada ou o teco. */
  const toBuild: Grip[] = ['reto', 'volta', 'curva'];
  function build() {
    if (!toBuild.length || phase !== 'menu' && phase !== 'pass' && phase !== 'aim' && phase !== 'end' || pointer !== null || swing) return;
    const now = gripOf(held[match.who]), next = toBuild.find(g => hand.ready(g) || shop.has(g)) ?? (toBuild.includes(now) ? now : toBuild[0]);
    if (!hand.ready(next)) { const made = shop.take(next); if (made) hand.adopt(made); else if (!shop.alive) hand.prepare(next, next === 'reto' ? 30 : next === now ? 12 : phase === 'aim' ? 4 : 8); return; }
    // no quadro seguinte vai para a placa, num canto de um pixel, para a primeira aparição não engasgar; a imagem inteira é redesenhada logo depois
    toBuild.splice(toBuild.indexOf(next), 1); dirty = shadows = true; hand.rehearse(next, () => { const { width, height } = renderer.getSize(new THREE.Vector2()); renderer.setViewport(0, 0, 1, 1); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); renderer.setViewport(0, 0, width, height); });
  }
  /** O punho sobe quando há meio-fio, lombada ou outra bolinha embaixo dele; depende da direção da mira. */
  function raise() { const a = match.from(angle + shake), b = tall ? match.from(angle + shake, true) : a; origin.x = a.x; origin.z = a.z; origin.y = mix(a.y, b.y, ease(tall)) - GRIP; }
  function turnTo(to: number) { if (phase !== 'aim') return; swing = { from: angle, to: angle + wrap(to - angle), at: performance.now() }; dirty = true; }
  function stance(up: boolean) { if (phase !== 'aim' || standing[match.who] === up) return; standing[match.who] = up; hud(); }
  /** Troca a pegada. Tocar de novo na curva muda o lado. */
  function hold(name: string) {
    if (phase !== 'aim') return; const now = held[match.who], next: Effect = name === 'curva' ? now === 'direita' ? 'esquerda' : 'direita' : name === 'volta' ? 'volta' : 'reto'; held[match.who] = next; hand.hold(gripOf(next)); shadows = true;
    tip = next === 'reto' ? 'Reto: segue em frente' : next === 'volta' ? 'Volta: bate e recua, perto do alvo' : `Curva para a ${next} · toque de novo: outro lado`; hud();
  }
  const picker = createPicker(renderer);
  /** Nome e cor de cada um no placar. */
  function scoreSeats(n: number) {
    const points = $('points'); points.classList.toggle('many', n > 2);
    for (let p=2;p<5;p++) {
      const id=`t${p}`; let side=document.getElementById(id)?.parentElement;
      if (!side && p<n) {
        side=document.createElement('span'); side.className='side'; side.dataset.extra='true'; side.dataset.player=String(p);
        const who=document.createElement('span'); who.className='who'; const total=document.createElement('b'); total.id=id; total.textContent='0';
        const focus=document.createElement('span'); focus.className='focus'; focus.id=`f${p}`; focus.setAttribute('role','img');
        for(let i=0;i<3;i++)focus.append(document.createElement('i')); side.append(who,total,focus); points.append(side);
      }
      if(side)side.hidden=p>=n;
    }
  }
  function paint() { scoreSeats(people.length);
    outfits(kit()).forEach(({ ink }, p) => document.body.style.setProperty(`--p${p}`, ink)); document.querySelectorAll<HTMLElement>('#points .who').forEach((e, p) => { e.textContent = NAMES[p] ?? ''; }); document.querySelectorAll('#points .ball').forEach((e, p) => e.setAttribute('aria-label', NAMES[p] ?? ''));
  }
  /** Quem joga agora. A bolinha nova compila com o cartão da vez na frente, e só então a velha sai: assim o que as duas têm em comum não é refeito. */
  function dress(list: Profile[], stake = MOST) {
    const before = outfits(kit()), count=people.length; people = list; NAMES = namesOf(people); paint();
    const desired = list.length + list.length * stake;
    if (count !== list.length || balls.length !== desired) {
      balls.forEach(({mesh})=> { scene.remove(mesh); (mesh.material as THREE.Material).dispose(); });
      balls.splice(0,balls.length,...[...outfits(kit()).map(o=>o.look),...Array.from({length:list.length*stake},(_,i)=>LOOKS[(i+3*Math.floor(i/stake))%LOOKS.length])].map(createMarble));
      balls.forEach(m=>scene.add(m.mesh)); spin=balls.map(()=>new THREE.Quaternion()); return;
    }
    outfits(kit()).forEach(({ look }, p) => { if (look === before[p]?.look) return; const old = balls[p].mesh; balls[p] = createMarble(look); scene.add(balls[p].mesh); void renderer.compileAsync(balls[p].mesh, camera, scene).then(() => (old.material as THREE.Material).dispose()); scene.remove(old); });
  }
  /** Aposta escolhida: cada um põe o nick e pega a cartinha, e a partida começa. Voltar no primeiro devolve ao menu, sem perder a partida em andamento. */
  async function choose(stake: number) {
    if (picker.open) return; sound.wake(); renderer.render(scene, camera); picker.show(); const list = await duo(picker, recall()?.people ?? people); picker.hide(); dirty = shadows = true; if (list) begin(stake, list);
  }
  function begin(stake: number, list: Profile[]) { if(network){online.close();network=undefined;} dress(list); remember({ people, stake }); again(); start(stake); }
  /** O atalho do menu: a mesma aposta, os mesmos nicks e as mesmas jogadeiras da última partida deste aparelho. Com uma partida parada, o lugar é do Continuar. */
  function again() { const last = recall(); $('last').hidden = !localChoices || !last || !!resume; if (last) { const [a, b] = namesOf(last.people); $('last').querySelector('small')!.textContent = `${a} e ${b}, ${last.stake} cada`; } }
  /** Aposta pedida; a que vale pode ser menor, se alguém tem menos no saquinho. Amistoso: alguém está com zero, e nada muda de dono. */
  let asked = 3, friendly = false;
  function start(stake: number) {
    asked = stake; const bags = NAMES.map(n => purseOf(n).marbles), least = Math.min(...bags), poor = NAMES[bags.indexOf(least)]; friendly = !least; if (least) stake = Math.min(stake, least);
    // Nas duas primeiras partidas do aparelho a mão treme pela metade; o cartão avisa.
    let played = 9; try { played = Number(localStorage.getItem('teco.partidas') ?? 0); localStorage.setItem('teco.partidas', String(played + 1)); } catch { /* sem armazenamento */ }
    gentle = played < 2 ? .5 : 1;
    match = new Match(seed++, stake, RING, 2, AID, kit()); round = undefined; last = undefined; resume = null; wiped = sunk = false; sent = took = robbed = 0; left = LIMIT; called = false; clock(0); balls.forEach(m => m.mesh.quaternion.identity()); message('', 0); sound.wake(); turn();
    handOver((friendly ? `Amistoso: ${poor} está sem burquinhas e ganha ${FIRST} amanhã. Os saquinhos não mudam. ` : stake < asked && stake < MOST ? `${stake === 1 ? 'Vale 1' : `Valem ${stake}`} de cada um: é o que ${poor} tem. ` : '') + 'Quem começa? Jogue da linha e pare o mais perto que der do círculo. Entrou no círculo, joga por último. Ainda não vale tirar.');
  }
  function handOver(text: string) {
    phase = 'pass'; $('who').textContent = NAMES[match.who]; $('pass').dataset.player = String(match.who); $('why').textContent = text; show('pass'); $('go').focus({ preventScroll: true }); hud();
  }
  function menu() {
    if(network){if(!confirm('Sair da partida? O que você ganhou nela volta para o círculo.'))return;online.close();network=undefined;round?.free();round=undefined;document.body.classList.remove('spectating');dress(recall()?.people??STARTERS);match=new Match(seed++,3,RING,2,AID,kit());phase='menu';resume=null;show('menu');turn();hud();return;}
    if (!['aim', 'pass', 'end'].includes(phase)) return; resume = phase === 'end' ? null : phase; phase = 'menu'; $('resume').hidden = !resume; again(); show('menu'); hud();
  }
  /** O rival perdeu a barra durante esta vez: ele fica sabendo ao receber o celular. */
  let wiped = false, sunk = false, sent = 0;
  /** O que saiu do círculo e o que foi roubado durante a vez toda: o cartão conta a vez, e não só o último teco. */
  let took = 0, robbed = 0;
  const cm = (v: number) => `${Math.max(1, Math.round(v))} cm`;
  const tell = message;
  function report(o: Outcome) {
    wiped ||= o.broke; sunk ||= o.sunk; sent += o.sent; const push = o.sunk ? `Rival para dentro${o.sent ? `: devolve ${o.sent}` : ''}` : '';
    const message = (text: string, ms: number) => tell(ownView() || !text ? text : `${NAMES[o.who]}: ${text}`, ms);
    if (o.kind === 'order') return message(o.gap! <= 0 ? 'Parou dentro: joga por último' : `Parou a ${cm(o.gap!)} do círculo`, 1900);
    took += o.taken; robbed += o.stolen;
    if (o.kind === 'inside') return message([(o.stolen ? `Levou ${o.stolen}, mas parou dentro` : 'Parou dentro') + (o.returned ? `: devolve ${o.returned}` : ''), push].filter(Boolean).join('  '), 1900);
    if (o.kind === 'pass') return message(push || (o.bare ? 'O rival não tinha nada para levar' : 'Não tirou nenhuma'), 1500);
    message([o.taken && `+${o.taken}`, o.stolen && `Levou ${o.stolen} do rival!`, push].filter(Boolean).join('  ') + (o.ready ? '  Mão Firme pronta!' : o.kind === 'again' && left ? '  Joga de novo' : ''), 1600);
  }
  function clock(seconds: number) {
    if(network){const now=Date.now()+onlineDeadlineOffset;left=network.gameDeadline?Math.max(0,(network.gameDeadline-now)/1000):LIMIT;
      const turnLeft=network.deadline?Math.max(0,Math.ceil((network.deadline-now)/1000)):0;
      const game=`${Math.floor(left/60)}:${String(Math.floor(left%60)).padStart(2,'0')}`,text=network.deadline?`${turnLeft}s · ${game}`:game;
      if($('clock').textContent!==text){$('clock').textContent=text;$('clock').classList.toggle('last',!!network.deadline&&turnLeft<=10);}return;}
    if (match.phase === 'play' && phase !== 'menu' && phase !== 'end') left = Math.max(0, left - seconds);
    const s = Math.ceil(left), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if ($('clock').textContent !== text) { $('clock').textContent = text; $('clock').classList.toggle('last', s <= 60); }
    if (!left && !called && phase === 'aim') { called = true; message('Tempo! Último teco', 2200); }
  }
  /** Fim de partida: acerta os saquinhos e as vitórias, e conta como ficaram. */
  function pay(w: number) {
    if (friendly) return ' Amistoso: os saquinhos não mudaram.';
    const now = NAMES.map((n, p) => change(n, match.gain(p), p === w ? 1 : 0)), prize = w < 0 ? undefined : SUPREMAS.find(s => s.wins === now[w].wins);
    return ` Saquinhos: ${now.map((b, p) => `${NAMES[p]} ${b.marbles}`).join(', ')}.${prize ? ` ${NAMES[w]} liberou a suprema ${prize.name}!` : ''}`;
  }
  function advance(o: Outcome) {
    const over = !left && match.phase === 'play'; if (over) match.close();
    if (over || o.kind === 'end') {
      phase = 'end'; const w = match.winner; $('total').textContent = w < 0 ? 'Empate!' : `${NAMES[w]} ganhou!`; $('end').dataset.player = String(w);
      $('summary').textContent = `${NAMES[0]}: ${plural(match.total(0))}. ${NAMES[1]}: ${plural(match.total(1))}.${over ? ' Acabou o tempo.' : ''}${pay(w)}`; show('end'); $('again').focus({ preventScroll: true }); return hud();
    }
    turn();
    if (o.kind === 'again') { phase = 'return'; since = performance.now(); return hud(); }
    if (o.kind === 'order') {
      if (o.first === undefined) return handOver(`${NAMES[o.who]} ${o.gap! <= 0 ? 'parou dentro do círculo' : `parou a ${cm(o.gap!)} do círculo`}. Sua vez: pare o mais perto que der, sem entrar.`);
      const back = match.rest.flatMap((r, p) => r || p === match.who ? [] : [NAMES[p]]);
      return handOver(`Você começa${match.rest[match.who] ? ': parou mais perto. Jogue de onde sua jogadeira está' : ', da linha: todos pararam dentro'}.${back.length && match.rest[match.who] ? ` ${back.join(' e ')} parou dentro: volta para a linha e joga por último.` : ''} Agora vale tirar e matar.`);
    }
    const rival = NAMES[o.who], where = match.rest[match.who] ? 'Você joga de onde sua jogadeira parou.' : 'Você joga de trás da linha.';
    const lost = wiped ? ' Sua Mão Firme zerou: o outro tirou duas na mesma vez.' : ''; wiped = false;
    const fell = sunk ? ` Ele empurrou sua jogadeira para dentro${sent ? `: você devolveu ${plural(sent)}` : ''}.` : ''; sunk = false; sent = 0;
    const got = [took && `tirou ${plural(took)} do círculo`, robbed && `levou ${robbed} de você`].filter(Boolean).join(' e '); took = robbed = 0;
    handOver(`${o.kind === 'inside' ? `${rival} parou dentro${o.returned ? ` e devolveu ${plural(o.returned)}` : ''}.` : got ? `${rival} ${got} antes de errar.` : `${rival} não tirou nenhuma.`}${fell} ${where}${lost}`);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((coarse ? 1.5e6 : 3.2e6) / (w * h))) * ratio); renderer.setSize(w, h, false); camera.aspect = w / h; dirty = true;
  }
  /** A mão na tela, da burquinha ao punho: é aqui que se pega. */
  const grip = { ax: 0, ay: 0, bx: 0, by: 0, r: 0 }, spot3 = new THREE.Vector3();
  function locate() {
    const w = canvas.clientWidth, h = canvas.clientHeight, on = (x: number, y: number, z: number) => { spot3.set(x, y, z).applyAxisAngle(up, -angle).add(rig.position).project(camera); return [(spot3.x + 1) / 2 * w, (1 - spot3.y) / 2 * h]; };
    [grip.ax, grip.ay] = on(0, GRIP, 0); [grip.bx, grip.by] = on(5, 3, 8); const [ex, ey] = on(5.5, GRIP, 0); grip.r = Math.max(48, Math.hypot(ex - grip.ax, ey - grip.ay));
  }
  function onHand(x: number, y: number) { locate(); const dx = grip.bx - grip.ax, dy = grip.by - grip.ay, t = clamp(((x - grip.ax) * dx + (y - grip.ay) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - grip.ax - dx * t, y - grip.ay - dy * t) < grip.r; }
  function arm() { sound.wake(); finger = undefined; mode = 'pull'; phase = 'charge'; press = performance.now(); swing = null; pressAngle = angle; power = cock = notch = 0; hud(); }
  function grab(e: PointerEvent) {
    arm(); const h = canvas.clientHeight; finger = new Pull(e.clientX, e.clientY, e.timeStamp, Math.max(SHORTEST, Math.min(h * (h > canvas.clientWidth ? .18 : .28), h - e.clientY - 14)));
  }
  /** O dedo é o dedão. Empurrar para a frente atira no instante em que ele passa pela burquinha. */
  function pull(e: PointerEvent, up = false) {
    if (!finger) return; const list = up ? [] : e.getCoalescedEvents?.() ?? []; let go = false;
    for (const s of list.length ? list : [e]) if (go = up ? finger.up(s.clientX, s.clientY, s.timeStamp) : finger.move(s.clientX, s.clientY, s.timeStamp)) break;
    power = within(finger.power); cock = finger.cock; angle = pressAngle - finger.side * FINE;
    if (go) shoot(); else if (up) cancel(); else { coach(); raise(); gauge(); click(); } dirty = true;
  }
  function tremor(now: number) { shake = firm ? 0 : sway(power / match.limit(), (now - press) / 1000, gentle, standing[match.who]) * match.shooter().body.sway; raise(); }
  function shoot() { if(network&&(!mine()||!network.deadline||network.pending))return; since = performance.now(); tremor(since); lean = match.aid(angle + shake, power, firm, standing[match.who], held[match.who]); snapping = finger?.pushing ? 16 : 55; phase = 'flick'; gauge(); hud(); }
  const cancel = () => { pointer = null; if (phase === 'charge') { phase = 'aim'; shake = 0; raise(); power = 0; gauge(); hud(); shadows = true; } };
  canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || pointer !== null || phase !== 'aim') return; pointer = e.pointerId; canvas.setPointerCapture(pointer); if (onHand(e.clientX, e.clientY)) grab(e); else { mode = 'look'; swing = null; downX = e.clientX; downY = e.clientY; } });
  // Deitado a mão fica longe dos dedões: há uma pega de cada lado, para destros e canhotos.
  for (const id of ['grip', 'gripLeft']) $(id).addEventListener('pointerdown', e => { if (e.button !== 0 || pointer !== null || phase !== 'aim') return; e.preventDefault(); pointer = e.pointerId; canvas.setPointerCapture(pointer); grab(e); });
  canvas.addEventListener('pointermove', e => {
    if (pointer !== e.pointerId) return; if (phase === 'charge') return pull(e); if (phase !== 'aim' || mode !== 'look') return;
    angle += (e.clientX - downX) * -TURN; tilt = clamp(tilt + (e.clientY - downY) * TURN * .6, -.5, .55); downX = e.clientX; downY = e.clientY; raise(); dirty = shadows = true;
  });
  canvas.addEventListener('pointerup', e => { if (pointer !== e.pointerId) return; pointer = null; if (phase === 'charge') pull(e, true); });
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); cancel(); });
  canvas.addEventListener('pointercancel', cancel); canvas.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) cancel(); }); addEventListener('blur', cancel);
  // Teclado: setas viram e dão força, espaço solta, Esc desiste, C muda a postura, 1 a 3 a pegada (3 de novo troca o lado), Q alterna rival e círculo
  addEventListener('keydown', e => {
    if (pointer !== null || phase !== 'aim' && phase !== 'charge') return; const rival = match.rest[nextRival()];
    if (e.key === 'Escape') cancel();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { swing = null; angle += (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey || phase === 'charge' ? .004 : .03); raise(); dirty = shadows = true; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (phase === 'aim') { if (e.key === 'ArrowDown') return; arm(); } power = cock = within(clamp(power + (e.key === 'ArrowUp' ? .05 : -.05))); if (power < .05) cancel(); coach(); gauge(); dirty = true; }
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat && phase === 'charge' && power) shoot(); }
    else if (e.key === 'c' || e.key === 'C') stance(!standing[match.who]);
    else if (e.key === '1' || e.key === '2' || e.key === '3') hold(['reto', 'volta', 'curva'][Number(e.key) - 1]);
    else if ((e.key === 'q' || e.key === 'Q') && rival) turnTo(Math.abs(wrap(facing(rival) - angle)) < .1 ? facing(RING) : facing(rival));
  });
  $('low').onclick = () => stance(false); $('high').onclick = () => stance(true);
  document.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach(b => b.onclick = () => { hold(b.dataset.hold!); b.blur(); });
  $('toRival').onclick = () => { const r = match.rest[nextRival(true)]; if (r) turnTo(facing(r)); }; $('toRing').onclick = () => turnTo(facing(RING));
  const assist = () => $('help').setAttribute('aria-pressed', String(help)); assist();
  const rules = (open: boolean) => { $('rulebook').hidden = !open; $('rules').setAttribute('aria-expanded', String(open)); $('rules').textContent = open ? 'Fechar regras' : 'Ver regras'; if (open) $('rules').scrollIntoView({ block: 'start' }); };
  $('rules').onclick = () => rules(!!$('rulebook').hidden);
  $('help').onclick = () => { help = !help; assist(); try { localStorage.setItem('teco.ajuda', help ? '1' : '0'); } catch { /* sem armazenamento */ } };
  $('firm').onclick = () => { if (!match.canFirm || phase !== 'aim') return; firm = !firm; $('firm').blur(); hud(); };
  $('reset').onclick = menu; $('sound').onclick = () => $('sound').setAttribute('aria-pressed', String(sound.toggle()));
  document.querySelectorAll<HTMLButtonElement>('[data-stake]').forEach(b => b.onclick = () => void choose(Number(b.dataset.stake)));
  $('last').onclick = () => { const last = recall(); if (last && !picker.open) begin(last.stake, last.people); };
  $('go').onclick = () => { if (phase !== 'pass' || $<HTMLButtonElement>('go').disabled) return; (document.activeElement as HTMLElement | null)?.blur(); show(null); phase = 'return'; since = performance.now(); hud(); };
  $('resume').onclick = () => { if (!resume) return; phase = resume; resume = null; (document.activeElement as HTMLElement | null)?.blur(); show(phase === 'pass' ? 'pass' : null); shadows = true; hud(); };
  $('again').onclick = () => { if(network) online.send({type:'again'}); else start(asked); }; $('change').onclick = menu;
  addEventListener('resize', resize); addEventListener('visibilitychange', () => sound.rest(document.hidden));
  $('music').setAttribute('aria-pressed', String(music.playing())); $('music').onclick = () => $('music').setAttribute('aria-pressed', String(music.toggle()));
  for (const kind of ['pointerup', 'keyup'] as const) addEventListener(kind, () => sound.wake(), { capture: true, passive: true }); // o celular só libera o som depois de um toque
  // O celular pode tirar a placa de vídeo de uma aba que ficou no fundo. Ao devolver, só as texturas geradas nela precisam ser refeitas: a partida continua.
  let gone = 0; canvas.addEventListener('webglcontextlost', () => { delete loading.dataset.result; loading.querySelector('span')!.textContent = 'Voltando para a rua…'; gone = window.setTimeout(() => fail('O celular fechou o 3D.'), 6000); });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(gone); gone = 0; try { bakeLight(); warm(); picker.tick(performance.now(), true); dirty = shadows = true; loading.dataset.result = 'ok'; } catch { location.reload(); } });

  /** Giro de cada bolinha quando o teco começou: a simulação parte sempre do zero. */
  let spin = balls.map(() => new THREE.Quaternion());
  const glassOf = (body: number) => { const p = round!.position(body); return { p: new THREE.Vector3(p.x, p.y, p.z), r: round!.radii[body], v: round!.speed(body), tint: balls[match.ids[body]].tint }; };
  /** Choque de vidro com vidro: faísca, e no forte uma câmera lenta curtinha, só no aparelho que está rodando liso. Uma por vez, para o bolo de batidas não engasgar. */
  function strike(speed: number, now: number, seen: ReturnType<typeof glassOf>[]) {
    const k = punch(speed); if (!spark || !k) return; spark.glass(seen, k);
    if (still.matches || k < .25 || now - braked < 450) return; braked = knockAt = now; knock = k; if (smooth) brake = SLOW;
  }
  function update(now: number, dt: number) {
    if (phase === 'aim' || phase === 'charge') {
      const want = +standing[match.who]; if (tall !== want) { tall = clamp(tall + Math.sign(want - tall) * dt / .3); raise(); dirty = shadows = true; }
      if (swing) { const t = clamp((now - swing.at) / 350); angle = mix(swing.from, swing.to, ease(t)); if (t === 1) { angle = wrap(angle); swing = null; } raise(); dirty = shadows = true; }
    }
    if (phase === 'charge' && finger?.rest(now)) { power = within(finger.power); angle = pressAngle - finger.side * FINE; coach(); gauge(); click(); }
    if (phase === 'charge') { tremor(now); if (tilt) tilt *= Math.exp(-dt * 12); dirty = shadows = true; }
    else if (phase === 'flick') {
      dirty = shadows = true;
      if (now - since > snapping) {
        if(network){
          const shot:Shot={angle:Math.round(wrap(angle+shake)*1e4)/1e4,power:Math.round(power*1e3)/1e3,...(firm?{firm:true}:{}),...(standing[match.who]?{up:true}:{}),...(held[match.who]!=='reto'?{grip:held[match.who] as Exclude<Effect,'reto'>}:{})};
          phase='sent'; since=now; sentSeq=network.seq??0; hud(); online.send({type:'shot',seq:network.seq??0,shot}); return;
        }
        balls.forEach((m, i) => spin[i].copy(m.mesh.quaternion)); round = match.fire(angle + shake, power, firm, standing[match.who], held[match.who], lean); sound.flick(power); dust?.flick(standing[match.who], origin.x, height(origin.x, origin.z), origin.z, power, angle); phase = 'fly'; since = now; acc = 0; hud(); }
    } else if (phase === 'sent' && now - since > 4000) { if (network?.deadline && !network.pending && mine()) { phase = 'aim'; hud(); } // a sala não respondeu: o teco não saiu
    } else if (phase === 'fly' && round) {
      dirty = true; brake = Math.max(0, brake - dt); acc += flow = dt * (1 - .62 * (brake / SLOW) ** .7 * knock);
      // o lugar da batida é o do passo em que ela aconteceu: no fim do quadro as duas já podem estar longe
      let peak = 0, seen: ReturnType<typeof glassOf>[] = [];
      while (acc >= TICK && round.running) { const from = round.hits.length; round.step(); acc -= TICK; if (spark) for (const h of round.hits.slice(from)) if (h.type === 'glass' && h.speed > peak) { peak = h.speed; if (punch(peak)) seen = match.ids.map((_, body) => glassOf(body)); } }
      let loud = 0; // um tilintar por quadro, o mais forte: num bolo de batidas o resto não se ouve
      for (const h of round.hits.splice(0)) if (h.type === 'glass') loud = Math.max(loud, h.speed); else if (h.type === 'stone') sound.stone(h.speed); else if (h.type === 'dirt') sound.dirt(h.speed); else if (h.type === 'goal' && match.ids[h.id] >= match.players) { sound.goal(h.count); spark?.out(glassOf(h.id)); }
      if (loud) { sound.glass(loud); strike(loud, now, seen); }
      sound.rolling(round.running ? round.speed(0) : 0);
      if (!round.running && now - since > 700) { phase = 'rest'; since = now; power = 0; gauge(); hud(); }
    } else if (phase === 'rest' && now - since > 350) {
      // A contagem do Round inclui a jogadeira rival; quem decide o que vale é a partida.
      last = match.settle(); round = undefined; prepare(); phase = 'result'; since = now; shadows = true; report(last); hud(); if(network){if(correction){const authoritative=correction;correction=undefined;if(match.summary()!==snapshotSummary(authoritative)){syncSnapshot(authoritative);confirmSeen();}}else submitSnapshot(localSeq);}
    } else if (phase === 'result' && now - since > (last!.kind === 'again' ? 900 : 1500)) { if(!network)advance(last!);else if(!shown){shown=true;if(!ownView()||!mine()){phase='watch';hud();}confirmSeen();} dirty = true; }
    else if (phase === 'return') { dirty = shadows = true; if (now - since > 620) { phase = 'aim'; adapt(false); hud(); } }
    if (clearAt && now > clearAt) { $('message').textContent = ''; clearAt = 0; }
  }
  const camPos = new THREE.Vector3(), camTo = new THREE.Vector3(), offset = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turned = new THREE.Quaternion();
  const labels=createSpectatorLabels(), watching=createWatchCamera(camera,canvas), seen={pos:new THREE.Vector3(),turned:new THREE.Quaternion(),fov:50};
  function place(now: number, dt: number) {
    const aiming = phase === 'aim' || phase === 'charge' || phase === 'flick' || phase === 'sent' || phase === 'menu', portrait = camera.aspect < .85;
    if (aiming || phase === 'return' || phase === 'watch') shooter = match.who; const own = ownView();
    // 0 = mirando, 1 = acompanhando a burquinha
    const travel = aiming ? 0 : phase === 'return' ? 1 - ease(clamp((now - since) / 620)) : phase === 'fly' ? ease(clamp((now - since) / 620)) : 1;
    const away = phase === 'fly' ? ease(clamp((now - since - 150) / 330)) : travel;
    rig.position.set(origin.x, origin.y, origin.z); rig.rotation.y = -angle; wrist.rotation.y = -shake;
    const snap = phase === 'fly' ? Math.min(1, (now - since) / 45) * (1 - ease(clamp((now - since - 120) / 300))) : 0, squeeze = phase === 'charge' ? power / match.limit(firm) : phase === 'flick' ? power * (1 - clamp((now - since) / snapping)) : 0;
    const bend = phase === 'charge' ? cock : phase === 'flick' ? cock * (1 - clamp((now - since) / snapping)) : 0; hand.pose(bend, snap); hand.stance(ease(tall)); const edge = calm(standing[shooter]), nervous = firm ? 0 : clamp((squeeze - edge) / (1 - edge)) * gentle, tremble = (squeeze * .035 + nervous * .06) * Math.sin(now * .046);
    // A mira treme na mão, não na câmera: a burquinha desliza de lado e continua alinhada, a partir do olho, com o rumo do teco.
    const low = canvas.clientHeight > canvas.clientWidth ? LOW : LOW_WIDE, view = { eye: mix(low.eye, HIGH.eye, ease(tall)), back: mix(low.back, HIGH.back, ease(tall)), pitch: mix(low.pitch, HIGH.pitch, ease(tall)) }, slide = away < 1 ? view.back * Math.tan(shake) * (1 - away) : 0, drawn = .7 * bend;
    wrist.position.set(9 * away + tremble + slide, -4.5 * away, 20 * away + drawn); hand.root.visible = away < .995 && own;
    // a mão sente o teco: recua, sobe um nada e assenta, como mola
    const kick = spark && phase === 'fly' && !still.matches ? spring((now - since) / 1000) * (.35 + .65 * power) : 0; wrist.position.z += 1.5 * kick; wrist.position.y += .45 * Math.abs(kick); wrist.rotation.x = .07 * kick; if (phase === 'fly' && (hand.root.visible || handSeen)) shadows = true; handSeen = hand.root.visible; // foi embora: mais uma vez, para a sombra sair do chão

    // Bolinhas: da simulação enquanto há um teco em curso, da partida no resto do tempo
    balls.forEach(m => m.mesh.visible = false); marks?.ground(match.seed);
    if (round) {
      // Na mão ela tem o tamanho da pegada; em voo chega ao tamanho de jogo, igual ao das burquinhas comuns.
      const grown = clamp((now - since) / 160), live = round, moving = phase === 'fly'; if (moving) trail?.begin(flow); else if (phase !== 'fly') { trail?.clear(); marks?.lift(); }
      match.ids.forEach((id, body) => {
        const { mesh } = balls[id], p = live.position(body), q = live.bodies[body].rotation(); mesh.visible = true; mesh.position.set(p.x, p.y, p.z); mesh.quaternion.set(q.x, q.y, q.z, q.w).multiply(spin[id]);
        if (moving) { dust?.watch(id, mesh.position, live.radii[body], height(p.x, p.z), flow); trail?.watch(id, mesh.position, live.radii[body], balls[id].tint); marks?.watch(id, mesh.position, live.radii[body]); }
        mesh.scale.setScalar(body || phase !== 'fly' ? live.radii[body] : shooterRadius + (live.radii[0] - shooterRadius) * grown);
      }); if (moving) trail?.end();
    } else { trail?.clear(); marks?.lift();
      const ground = (id: number, x: number, z: number, r: number) => { const { mesh } = balls[id]; mesh.visible = true; mesh.position.set(x, height(x, z) + r, z); mesh.scale.setScalar(r); };
      for (const m of match.inRing) ground(match.players + m.id, m.x, m.z, m.radius);
      const held = aiming || phase === 'return'; match.rest.forEach((s, p) => { if (s && !(held && p === match.who)) ground(p, s.x, s.z, match.shooter(p).body.radius); });
      if (phase === 'watch' && network && !match.rest[match.who]) ground(match.who, 0, 0, match.shooter().body.radius); // quem está na linha espera com a jogadeira no chão
      if (held) { const { mesh } = balls[match.who]; mesh.visible = true; mesh.position.copy(offset.set(tremble + slide, gripCenter.y, drawn)).applyAxisAngle(up, -angle).add(rig.position); mesh.scale.setScalar(shooterRadius * (phase === 'return' ? Math.max(.001, 1 - travel) : 1)); mesh.quaternion.copy(turned.setFromAxisAngle(up, -angle)); }
    }
    let used = 0; for (const { mesh, glow } of balls) if (mesh.visible) { const p = mesh.position; shared.marbles.value[used].set(p.x, p.y, p.z, mesh.scale.x); shared.glass.value[used++].copy(glow); } shared.marbleCount.value = used;

    // Ajuda de mira, desligada por padrão: risco curto à frente da mão e, de pé, onde a burquinha vai cair
    const guide = help && (phase === 'aim' || phase === 'charge'), sin = Math.sin(angle + shake), cos = Math.cos(angle + shake), up2 = standing[match.who], bow = held[match.who] === 'direita' ? 1 : held[match.who] === 'esquerda' ? -1 : 0;
    dots.forEach((d, i) => { const fall = i === 3, t = fall ? STAND.near + (STAND.far - STAND.near) * power : 6 + i * 5, bent = bow * EFFECT.bend * match.shooter().body.effect * t * t / 2, x = origin.x + sin * t + cos * bent, z = origin.z - cos * t + sin * bent; d.visible = guide && (fall ? up2 && power > 0 : !up2); if (d.visible) { d.position.set(x, height(x, z) + .16, z); d.scale.setScalar(fall ? 2.6 : .8); } });
    // Câmera: olho atrás da mão; em voo, acompanha a burquinha de perto
    const want = phase === 'charge' && power ? 1 : 0; if (Math.abs(want - focus) > .002) { focus += (want - focus) * (1 - Math.exp(-dt * 9)); dirty = true; } else focus = want;
    camera.fov = (portrait ? FOV.portrait : FOV.landscape) * mix(1, FOV.focus, focus); camera.updateProjectionMatrix();
    const s = balls[shooter].mesh.position, chase = phase === 'fly' || phase === 'rest', d = chase ? clamp((s.x - origin.x) * Math.sin(angle) + (origin.z - s.z) * Math.cos(angle), 0, 330) : phase === 'result' || phase === 'end' ? follow.z : 0;
    follow.z += (d - follow.z) * (1 - Math.exp(-dt * 5)); if (aiming) follow.z = 0; if (Math.abs(d - follow.z) > .05) dirty = true;
    const side = chase ? (s.x - origin.x) * Math.cos(angle) + (s.z - origin.z) * Math.sin(angle) : phase === 'result' || phase === 'end' ? follow.x / .6 : 0;
    follow.x += (side * .6 - follow.x) * (1 - Math.exp(-dt * 4)); if (aiming) follow.x = 0;
    const ahead = Math.max(follow.z * .3, follow.z - 38), pitch = mix(view.pitch + (portrait ? 0 : .02) + .05 * focus - tilt, .40, travel);
    camPos.set(follow.x * travel, mix(view.eye, 44 - origin.y, travel), view.back - ahead * travel).applyAxisAngle(up, -angle).add(rig.position);
    camTo.set(0, -Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, -angle); camera.position.copy(camPos); camera.lookAt(camTo.add(camPos));
    const jolt = knock * spring((now - knockAt) / 1000, 62, 15); if (jolt) { camera.rotateX(.0065 * jolt); camera.rotateZ(.004 * jolt); dirty = true; }
    camera.updateMatrixWorld(); // sem isto, a projeção abaixo usaria a câmera do quadro anterior
    if (own) watching.leave();
    else { const from = match.rest[match.who] ?? { x: 0, z: 0 }, flying = round?.bodies[0]?.linvel(); if (watching.place(round ? balls[shooter].mesh.position : from, flying ? { x: flying.x * 3.2, z: flying.z * 3.2 } : null, dt, seen)) dirty = true; }
    if (dirty) { seen.pos.copy(camera.position); seen.turned.copy(camera.quaternion); seen.fov = camera.fov; }
    labels(!!network && phase !== 'charge' && phase !== 'flick' && phase !== 'menu' && phase !== 'end', NAMES, match.who, own ? shooter : -1, balls, camera, canvas);
    if (phase === 'aim') { compass(); locate(); }
    if (query.has('camera')) { const [x, y, z] = query.get('camera')!.split(',').map(Number); camera.position.set(x, y, z); camera.lookAt(0, 4, -22); }
    if (query.has('crop')) { const [x, y, w, h] = query.get('crop')!.split(',').map(Number); camera.setViewOffset(1672, 941, x, y, w, h); }
    sun.target.position.set(origin.x + 2 * Math.sin(-angle), origin.y, origin.z + 2 * Math.cos(angle)); sun.position.copy(SUN).multiplyScalar(100).add(sun.target.position);
  }
  /** Setas na borda para o que ficou fora do quadro: a jogadeira rival e o círculo. */
  let rivalIndex=-1;
  function nextRival(cycle=false) {
    const candidates=match.rest.flatMap((r,p)=>r && p!==match.who ? [p] : []);
    if(!candidates.length)return (match.who+1)%match.players;
    if(!candidates.includes(rivalIndex))rivalIndex=candidates[0];
    else if(cycle)rivalIndex=candidates[(candidates.indexOf(rivalIndex)+1)%candidates.length];
    return rivalIndex;
  }
  function compass() {
    const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), rival = match.rest[nextRival()];
    for (const [id, target] of [['toRival', rival], ['toRing', RING]] as const) { const d = target ? wrap(facing(target) - angle) : 0, side = !target || Math.abs(d) < half * .92 ? '' : d < 0 ? 'left' : 'right', e = $(id); if (e.dataset.side !== side) { e.dataset.side = side; e.hidden = !side; } }
    $('toRival').dataset.player = String(nextRival());
  }
  const pace: number[] = []; let roof = 1;
  /** Resolução conforme o ritmo do último teco, ou da chegada da mão antes do primeiro. Só muda entre jogadas: realocar a imagem no meio do movimento dá engasgo. */
  function adapt(up = true) {
    // `up` falso só reduz: a chegada da mão é mais leve que um teco. Vale o quadro que três em cada quatro alcançam: a mediana escondia o celular que engasga de vez em quando.
    // Muito lento, desce dois degraus de uma vez; o degrau que já engasgou não é tentado de novo, senão a imagem ficaria subindo e descendo
    const n = pace.length, slow = n > 8 ? pace.sort((a, b) => a - b)[Math.floor(n * .75)] : 20; pace.length = 0; if (n > 8) smooth = slow < 30;
    if (slow > 24 && ratio > .6) { roof = Math.max(.6, ratio - .07); ratio = clamp(ratio + (slow > 40 ? -.28 : -.14), .6, 1); resize(); }
    else if (up && slow < 18.5 && ratio < roof) { ratio = Math.min(roof, ratio + .07); resize(); }
  }
  function frame(now: number) {
    if (gone) { before = now; requestAnimationFrame(frame); return; } // sem placa de vídeo a partida espera
    if (picker.open) { // as mãos continuam chegando atrás das cartinhas, mas nunca com o dedo arrastando
      before = now; const missing = toBuild.length; if (!picker.busy) build(); picker.tick(now, missing !== toBuild.length); requestAnimationFrame(frame); return;
    }
    const passed = (now - before) / 1000, dt = Math.min(.08, passed); before = now; if (passed < 5) clock(passed); build(); { const rolling = phase === 'charge' || phase === 'flick' || phase === 'fly'; shop.pause(rolling); music.rest(rolling); } update(now, dt); place(now, dt); if (dust?.tick(dt)) dirty = true; if (spark?.tick(dt)) dirty = true;
    if (dirty) { if (!still.matches) motes?.tick(Math.min(.05, (now - aired) / 1000), renderer.domElement.height, camera.fov); aired = now;
      dirty = false; if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false; }
      renderer.render(scene, camera);
      if (phase === 'charge' || phase === 'fly' || phase === 'return') pace.push(dt * 1000);
      const p = balls[shooter].mesh.position; Object.assign(loading.dataset, { ballX: p.x.toFixed(2), ballY: p.y.toFixed(2), ballZ: p.z.toFixed(2), angle: angle.toFixed(3), hand: hand.grip, power: power.toFixed(2), tall: tall.toFixed(2), grip: `${Math.round(grip.ax)},${Math.round(grip.ay)}`, triangles: String(renderer.info.render.triangles), calls: String(renderer.info.render.calls) });
    }
    requestAnimationFrame(frame);
  }
  if (query.has('debug')) Object.assign(window, { teco: { music: music.state, scene, renderer, camera, hand, sun, get match() { return match; }, turn: () => { turn(); show(null); resume = null; phase = 'aim'; hud(); } } });
  function snapshotSummary(s:Snapshot){let h=2166136261;const raw=JSON.stringify(s);for(let i=0;i<raw.length;i++)h=Math.imul(h^raw.charCodeAt(i),16777619);return(h>>>0).toString(16).padStart(8,'0');}
  function syncSnapshot(s:Snapshot) {
    if(round){round.free();round=undefined;}
    correction=undefined; shown=true; match=Match.load(s); prepare(); turn(); phase='watch'; shadows=dirty=true;hud();
  }
  function submitSnapshot(seq:number) {
    if(!network||seq<0||!seated()||round||match.departed.includes(network.players.findIndex(p=>p.id===network?.me)))return;
    online.send({type:'snapshot',seq,snapshot:match.save(),summary:match.summary()});
  }
  function relay(m:Extract<ServerMessage,{type:'shot'|'fact'}>) {
    if(!network||m.seq<=seqApplied)return;
    seqApplied=localSeq=m.seq; acceptedSeq=-1;pointer=null;correction=undefined; network.deadline=undefined;network.pending={...m,player:m.type==='shot'?m.player:match.who,accepted:false};
    shown=m.type==='fact';
    if(m.type==='fact'){const who=match.who;match.apply(m.fact);phase='watch';turn();hud();if(m.fact.event==='timeout')message(`${NAMES[who]} perdeu a vez`,1800);else if(m.fact.event==='leave')message(`${NAMES[m.fact.player!]} saiu`,1800);submitSnapshot(m.seq);return;}
    if(round){round.free();round=undefined;}
    angle=m.shot.angle; power=m.shot.power; firm=!!m.shot.firm; standing[match.who]=!!m.shot.up;tall=+standing[match.who];held[match.who]=m.shot.grip??'reto';shooter=match.who;raise();
    balls.forEach((b,i)=>spin[i].copy(b.mesh.quaternion)); dust?.flick(standing[match.who],origin.x,height(origin.x,origin.z),origin.z,power,angle);round=match.replay(m.shot); phase='fly';since=performance.now();acc=0;shadows=dirty=true;sound.flick(power);hud();
  }
  function onlineState(s:RoomState,initial=false) {
    const previous=network;network=s;onlineDeadlineOffset=(s.serverNow??Date.now())-Date.now();
    if(s.phase!=='play'){
      if(s.snapshot&&previous?.matchId===s.matchId)syncSnapshot(s.snapshot);
      phase=s.phase==='end'?'end':'menu';show(null);hud();return;
    }
    if(initial || previous?.matchId!==s.matchId) {
      seqApplied=-1;localSeq=-1;acceptedSeq=-1;stateSeq=-1;dress(s.players.map(p=>({nick:p.nick,shooter:p.shooter})),s.stake);
      standing=Array<boolean>(5).fill(false);held=Array<Effect>(5).fill('reto');gentle=1;friendly=!!s.friendly;resume=null;last=undefined;
      match=new Match(s.seed!,s.stake,RING,s.players.length,AID,kit(),true);round=undefined;turn();show(null);phase='watch';
      if(s.snapshot){syncSnapshot(s.snapshot);seqApplied=(s.seq??0)-1;}
    }
    if(s.pending){
      if(s.pending.accepted&&s.snapshot){acceptedSeq=localSeq=seqApplied=s.pending.seq;if(round){correction=s.snapshot;return;}if(match.summary()!==snapshotSummary(s.snapshot))syncSnapshot(s.snapshot);confirmSeen();}
      else if(s.pending.seq>seqApplied){
        if(s.snapshot)syncSnapshot(s.snapshot);
        if(s.pending.shot)relay({type:'shot',seq:s.pending.seq,shot:s.pending.shot,player:s.pending.player});
        else if(s.pending.fact)relay({type:'fact',seq:s.pending.seq,fact:s.pending.fact});
      }
      return;
    }
    // Authoritative room state opens the next turn; never play before the receipt.
    if(s.snapshot&&((s.seq??0)>stateSeq||initial)){if(match.summary()!==snapshotSummary(s.snapshot))syncSnapshot(s.snapshot);seqApplied=(s.seq??0)-1;} stateSeq=s.seq??0;
    if(!s.deadline){phase='watch';hud();return;}
    if(mine()){
      const again=phase==='result';
      if(!['aim','charge','flick','return'].includes(phase)&&!(phase==='sent'&&sentSeq===s.seq)){turn();phase=again?'return':'aim';since=performance.now();if(!again){message('Sua vez!',1600);sound.cock(.6);}}
    }else{phase='watch';turn();}
    hud();dirty=true;
  }
  const online=createOnline({
    ready:()=>!$<HTMLButtonElement>('go').disabled,
    start:s=>onlineState(s,true),
    event:m=>{
      if(m.type==='state'){const s={...m.state,me:m.me};if(network||s.phase==='play')onlineState(s);return;}
      if(!network)return;
      if(m.type==='shot'||m.type==='fact')relay(m);
      else if(m.type==='snapshot'){if(m.seq<seqApplied)return; acceptedSeq=localSeq=seqApplied=m.seq; if(round){correction=m.snapshot;return;} const same=match.summary()===m.summary;
        if(!same)syncSnapshot(m.snapshot); confirmSeen();
      }else if(m.type==='requestSnapshot'){submitSnapshot(m.seq);}
      else if(m.type==='error'&&phase==='sent'&&network.deadline&&mine()){phase='aim';hud();}
    },
    exit:()=>{if(network){network=undefined;round?.free();round=undefined;dress(recall()?.people??STARTERS);match=new Match(seed++,3,RING,2,AID,kit());turn();} phase='menu';show('menu');hud();},
    pick:async(initial,purse)=>{
      renderer.render(scene,camera);picker.show();
      const result=await picker.ask({seat:'Sua jogadeira',note:'Saquinho online, separado deste aparelho.',profile:initial,go:'Entrar',fixedNick:true,purse:n=>({name:n,marbles:purse.marbles,wins:purse.wins})});picker.hide();dirty=shadows=true;
      return result.back?null:result.profile;
    }
  });
  $('create-room').onclick=()=>online.open('create');
  $('join-room').onclick=()=>online.open('join');
  $('same-phone').onclick=()=>{ localChoices=true; $('local-stake').hidden=false;document.querySelector<HTMLElement>('#menu .choice')!.hidden=false;again(); };
  if(online.enabled&&!query.has('debug')) {$('local-stake').hidden=true;document.querySelector<HTMLElement>('#menu .choice')!.hidden=true;}

  // Com o online ligado, `?dono` cuida dos saquinhos da internet e `?dono=aparelho`, dos deste celular.
  if(query.has('dono')) {if(online.enabled&&query.get('dono')!=='aparelho')online.owner();else openOwner();}
  else if(query.has('sala')) online.open('join',query.get('sala')!);
  // Ainda sob a tela de abertura, um quadro com tudo à vista: nenhum material fica para compilar quando a pessoa virar
  function warm() {
    const kept: [THREE.Object3D, boolean, boolean][] = []; scene.traverse(o => { kept.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); for (const [o, visible, culled] of kept) { o.visible = visible; o.frustumCulled = culled; }
  }
  // Os testes entram direto na mira: com eles tudo chega antes do menu.
  if (query.has('debug')) { await rehearsal; while (!hand.ready('reto')) { build(); await nextFrame(); } }
  paint(); again(); turn(); show('menu'); hud(); resize(); before = performance.now(); place(before, 0); warm(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  done('light'); await nextFrame(); loading.dataset.result = 'ok'; requestAnimationFrame(frame); void picker.prepare();
  await rehearsal; while (!hand.ready('reto')) await nextFrame();
  $<HTMLButtonElement>('go').disabled = false; $('go').textContent = 'Jogar';
}
run().catch(error => { fail(/WebGL/.test(String(error)) ? 'Este navegador não abriu o 3D. Se veio pelo WhatsApp, abra o link no Chrome ou no Safari.' : 'Não deu para abrir o jogo. Confira a internet.'); console.error(error); });
