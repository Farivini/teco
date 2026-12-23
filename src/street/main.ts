import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { bakeAll } from './bake.ts';
import { environment, shared, SUN, useBaked } from './light.ts';
import { createGround, RING } from './ground.ts';
import { createMarble, type Glass } from './marble.ts';
import { ARM_AXIS, gripCenter, shooterRadius, StreetHand, WRIST_AT } from './hand.ts';
import { height, room } from './field.ts';
import { BAG, Match, type Outcome } from './match.ts';
import { nailMaterial, skinMaterial } from './skin.ts';
import { createScenery } from './scenery.ts';
import { GRIP, SHOOTER_RADIUS, TICK, type Round } from './round.ts';
import { CALM, FULL, sway } from './nerve.ts';
import * as sound from './sound.ts';
import { EYE, PITCH, REF_FOV } from './view.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), loading = $('loading'), query = new URLSearchParams(location.search);
const PLAYERS: Glass[] = [
  { tint: 0x3fbba6, ribbon: 0xf6eeb8, clear: .85, tilt: 1.25, wave: .42, glow: .8 },
  { tint: 0xf06a2a, ribbon: 0xfff2cf, second: 0x7a1f10, clear: .70, tilt: 1.05, wave: .40, glow: .9 },
];
const NAMES = ['Jogador 1', 'Jogador 2'];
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
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t: number) => t * t * (3 - 2 * t);

async function run() {
  await nextFrame();
  const coarse = matchMedia('(pointer:coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .84;
  const baked = bakeAll(renderer, coarse ? 1024 : 2048); useBaked(baked);
  const scene = new THREE.Scene(); scene.environment = environment(renderer); scene.environmentIntensity = .55; scene.fog = new THREE.FogExp2('#e2b98a', .0003);
  const sun = new THREE.DirectionalLight('#ffc894', 3.25), reach = 34; sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 220 });
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; sun.shadow.radius = 3; scene.add(sun, sun.target, new THREE.HemisphereLight('#ffe6c8', '#8a5636', .16));
  await nextFrame();
  scene.add(createGround(baked), createScenery(coarse));
  await nextFrame();
  const skin = { fillDir: { value: new THREE.Vector3(-.50, .74, .45).normalize() }, armAxis: { value: ARM_AXIS }, wristAt: { value: WRIST_AT }, fillPower: { value: .25 } };
  const hand = new StreetHand(skinMaterial(skin), nailMaterial(skin), coarse ? .18 : .14);
  /** Suporte: mão e câmera giram em torno do ponto de contato da burquinha. */
  const rig = new THREE.Group(), wrist = new THREE.Group(); hand.root.position.set(-gripCenter.x, 0, -gripCenter.z); wrist.add(hand.root); rig.add(wrist); scene.add(rig);
  /** Uma malha por jogadeira e depois uma por burquinha, na mesma numeração de `Match.ids`. */
  const balls = [...PLAYERS, ...Array.from({ length: BAG * PLAYERS.length }, (_, i) => LOOKS[(i + 3 * Math.floor(i / BAG)) % LOOKS.length])].map(createMarble); balls.forEach(m => scene.add(m.mesh));
  const dots = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: i ? .96 : .6, toneMapped: false, fog: false, depthWrite: false })); scene.add(m); return m; });
  await RAPIER.init();

  const camera = new THREE.PerspectiveCamera(REF_FOV, 1, 1, 9000);
  /** aim…flick: na mão; fly: rolando; rest: parou; result: mostra o que aconteceu; pass: passa o celular; return: a mão volta. */
  type Phase = 'menu' | 'pass' | 'aim' | 'charge' | 'flick' | 'fly' | 'rest' | 'result' | 'return' | 'end';
  let seed = query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 1e9), match = new Match(seed, 3, RING), round: Round | undefined, last: Outcome | undefined;
  let phase: Phase = 'menu', resume: Phase | null = null, origin = { x: 0, y: 0, z: 0 };
  /** `angle` é onde o jogador mira; `shake` é o tremor somado agora. O teco sai na soma dos dois. */
  let shake = 0, firm = false, gentle = 1;
  let angle = 0, yaw = 0, base = 0, press = 0, pressAngle = 0, downX = 0, power = 0, since = 0, before = 0, acc = 0, pointer: number | null = null, dirty = true, shadows = true, clearAt = 0, ratio = 1;
  const follow = new THREE.Vector3(), message = (text: string, ms = 1000) => { $('message').textContent = text; clearAt = performance.now() + ms; };
  const plural = (n: number) => `${n} ${n === 1 ? 'burquinha' : 'burquinhas'}`;
  const show = (id: 'menu' | 'pass' | 'end' | null) => { for (const c of ['menu', 'pass', 'end']) $(c).hidden = c !== id; };

  function hud() {
    dirty = true; const playing = phase !== 'menu' || !!resume;
    $('name').textContent = NAMES[match.who]; $('turn').dataset.player = String(match.who); $('t0').textContent = String(match.total(0)); $('t1').textContent = String(match.total(1));
    match.focus.forEach((v, p) => { const bar = $(`f${p}`); bar.setAttribute('aria-label', `Mão Firme: ${v} de ${FULL}`); [...bar.children].forEach((d, i) => d.classList.toggle('on', i < v)); });
    const offer = match.canFirm && (phase === 'aim' || phase === 'charge' || phase === 'flick' || phase === 'return'); if (!offer && phase !== 'fly') firm = false; $('firm').hidden = !offer; $('firm').setAttribute('aria-pressed', String(firm)); $('force').classList.toggle('firm', firm);
    document.body.classList.toggle('idle', !playing); $('hint').style.opacity = phase === 'aim' && match.log.length < 2 ? '1' : '0';
    Object.assign(loading.dataset, { phase, who: String(match.who), stage: match.phase, shots: String(match.log.length), ring: String(match.inRing.length), totals: `${match.total(0)}-${match.total(1)}`, last: last?.kind ?? '' });
  }
  function gauge() { $('power').style.transform = `scaleX(${power})`; $('power').parentElement!.setAttribute('aria-valuenow', String(Math.round(power * 100))); }
  const limit = (v: number) => clamp(v, base - .95, base + .95);
  /** Coloca a mão e a câmera atrás da jogadeira da vez, voltadas para o meio do círculo. */
  function turn() {
    const s = match.spot(), toRing = Math.atan2(RING.x - s.x, s.z - RING.z), line = !match.rest[match.who];
    base = line ? 0 : toRing; yaw = base; angle = toRing; power = 0; shake = 0; firm = false; pointer = null; shadows = true; follow.z = 0; gauge(); raise();
  }
  /** O punho sobe quando há meio-fio ou outra bolinha embaixo dele; depende da direção da mira. */
  function raise() { const f = match.from(angle + shake); origin.x = f.x; origin.z = f.z; origin.y = f.y - GRIP; }
  function start(stake: number) {
    // Nas duas primeiras partidas do aparelho a mão treme pela metade; o cartão avisa.
    let played = 9; try { played = Number(localStorage.getItem('teco.partidas') ?? 0); localStorage.setItem('teco.partidas', String(played + 1)); } catch { /* sem armazenamento */ }
    gentle = played < 2 ? .5 : 1;
    match = new Match(seed++, stake, RING); round = undefined; last = undefined; resume = null; wiped = false; balls.forEach(m => m.mesh.quaternion.identity()); message('', 0); sound.wake(); turn();
    handOver('Tira-início: jogue de trás da linha. Começa quem tirar mais do círculo. Se ninguém tirar, quem chegar mais perto.' + (gentle < 1 ? ' Primeiras partidas: a mão treme menos com força demais.' : ''));
  }
  function handOver(text: string) {
    phase = 'pass'; $('who').textContent = NAMES[match.who]; $('pass').dataset.player = String(match.who); $('why').textContent = text; show('pass'); $('go').focus({ preventScroll: true }); hud();
  }
  function menu() {
    if (!['aim', 'pass', 'end'].includes(phase)) return; resume = phase === 'end' ? null : phase; phase = 'menu'; $('resume').hidden = !resume; show('menu'); hud();
  }
  /** O rival perdeu a barra durante esta vez: ele fica sabendo ao receber o celular. */
  let wiped = false;
  function report(o: Outcome) {
    wiped ||= o.broke;
    if (o.kind === 'order') return message(o.taken ? `Tirou ${o.taken}!` : 'Não tirou nenhuma', 1500);
    if (o.kind === 'inside') return message(o.returned ? `Parou dentro: devolve ${o.returned}` : 'Parou dentro', 1900);
    if (o.kind === 'pass') return message('Não tirou nenhuma', 1300);
    message([o.taken && `+${o.taken}`, o.stolen && `Levou ${o.stolen} do rival!`].filter(Boolean).join('  ') + (o.ready ? '  Mão Firme pronta!' : o.kind === 'again' ? '  Joga de novo' : ''), 1600);
  }
  function advance(o: Outcome) {
    if (o.kind === 'end') {
      phase = 'end'; const w = match.winner; $('total').textContent = w < 0 ? 'Empate!' : `${NAMES[w]} ganhou!`; $('end').dataset.player = String(w);
      $('summary').textContent = `${NAMES[0]}: ${plural(match.total(0))}. ${NAMES[1]}: ${plural(match.total(1))}.`; show('end'); $('again').focus({ preventScroll: true }); return hud();
    }
    turn();
    if (o.kind === 'again') { phase = 'return'; since = performance.now(); return hud(); }
    if (o.kind === 'order') return handOver(o.first === undefined ? 'Sua vez no tira-início. Jogue de trás da linha.' : `Você começa: ${o.more ? 'tirou mais do círculo' : 'chegou mais perto'}. Tirou e saiu do círculo, joga de novo.`);
    const rival = NAMES[o.who], where = match.rest[match.who] ? 'Você joga de onde sua jogadeira parou.' : 'Você joga de trás da linha.';
    const lost = wiped ? ' Sua Mão Firme zerou: o outro tirou duas na mesma vez.' : ''; wiped = false;
    handOver(`${o.kind === 'inside' ? `${rival} parou dentro${o.returned ? ` e devolveu ${plural(o.returned)}` : ''}.` : `${rival} não tirou nenhuma.`} ${where}${lost}`);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((coarse ? 1.5e6 : 3.2e6) / (w * h))) * ratio); renderer.setSize(w, h, false); camera.aspect = w / h; dirty = true;
  }
  function aimBy(e: PointerEvent) { const dx = (e.clientX - downX) / Math.min(innerWidth, 900); angle = limit(pressAngle + dx * (.55 + Math.abs(dx) * 1.3)); raise(); }
  const charged = (now: number) => clamp((now - press) / 1100);
  function begin() { sound.wake(); phase = 'charge'; press = performance.now(); pressAngle = angle; power = 0; hud(); }
  function tremor(now: number) { shake = firm ? 0 : sway(power, (now - press) / 1000, gentle); raise(); }
  function shoot() { power = Math.max(.05, charged(performance.now())); tremor(performance.now()); phase = 'flick'; since = performance.now(); gauge(); hud(); }
  canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || pointer !== null || phase !== 'aim') return; pointer = e.pointerId; canvas.setPointerCapture(pointer); downX = e.clientX; begin(); });
  canvas.addEventListener('pointermove', e => { if (pointer === e.pointerId && phase === 'charge') { aimBy(e); dirty = true; } });
  canvas.addEventListener('pointerup', e => { if (pointer !== e.pointerId) return; pointer = null; if (phase === 'charge') { aimBy(e); shoot(); } });
  const cancel = () => { pointer = null; if (phase === 'charge') { phase = 'aim'; angle = pressAngle; shake = 0; raise(); power = 0; gauge(); hud(); shadows = true; } };
  canvas.addEventListener('pointercancel', cancel); canvas.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) cancel(); }); addEventListener('blur', cancel);
  addEventListener('keydown', e => { if (e.target instanceof HTMLButtonElement) return; if (e.key === ' ' && !e.repeat && phase === 'aim') { e.preventDefault(); begin(); } if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (phase === 'aim' || phase === 'charge')) { angle = limit(angle + (e.key === 'ArrowLeft' ? -.02 : .02)); raise(); dirty = true; } });
  addEventListener('keyup', e => { if (e.key === ' ' && phase === 'charge' && pointer === null) { e.preventDefault(); shoot(); } });
  $('firm').onclick = () => { if (!match.canFirm || phase !== 'aim') return; firm = !firm; $('firm').blur(); hud(); };
  $('reset').onclick = menu; $('sound').onclick = () => $('sound').setAttribute('aria-pressed', String(sound.toggle()));
  document.querySelectorAll<HTMLButtonElement>('[data-stake]').forEach(b => b.onclick = () => start(Number(b.dataset.stake)));
  $('go').onclick = () => { if (phase !== 'pass') return; (document.activeElement as HTMLElement | null)?.blur(); show(null); phase = 'return'; since = performance.now(); hud(); };
  $('resume').onclick = () => { if (!resume) return; phase = resume; resume = null; (document.activeElement as HTMLElement | null)?.blur(); show(phase === 'pass' ? 'pass' : null); shadows = true; hud(); };
  $('again').onclick = () => start(match.stake); $('change').onclick = menu;
  addEventListener('resize', resize); canvas.addEventListener('webglcontextrestored', () => location.reload());

  /** Giro de cada bolinha quando o teco começou: a simulação parte sempre do zero. */
  const spin = balls.map(() => new THREE.Quaternion());
  function update(now: number, dt: number) {
    if (phase === 'charge') { power = charged(now); tremor(now); gauge(); dirty = shadows = true; }
    else if (phase === 'flick') {
      dirty = shadows = true;
      if (now - since > 55) { balls.forEach((m, i) => spin[i].copy(m.mesh.quaternion)); round = match.fire(angle + shake, power, firm); sound.flick(power); phase = 'fly'; since = now; acc = 0; hud(); }
    } else if (phase === 'fly' && round) {
      dirty = true; acc += dt; while (acc >= TICK && round.running) { round.step(); acc -= TICK; }
      for (const h of round.hits.splice(0)) if (h.type === 'glass') sound.glass(h.speed); else if (h.type === 'stone') sound.stone(h.speed); else if (match.ids[h.id] >= PLAYERS.length) sound.goal(h.count);
      sound.rolling(round.running ? round.speed(0) : 0);
      if (!round.running && now - since > 700) { phase = 'rest'; since = now; power = 0; gauge(); hud(); }
    } else if (phase === 'rest' && now - since > 350) {
      // A contagem do Round inclui a jogadeira rival; quem decide o que vale é a partida.
      last = match.settle(); round = undefined; phase = 'result'; since = now; shadows = true; report(last); hud();
    } else if (phase === 'result' && now - since > (last!.kind === 'again' ? 900 : 1500)) { advance(last!); dirty = true; }
    else if (phase === 'return') { dirty = shadows = true; if (now - since > 620) { phase = 'aim'; hud(); } }
    if (clearAt && now > clearAt) { $('message').textContent = ''; clearAt = 0; }
  }
  const camPos = new THREE.Vector3(), camTo = new THREE.Vector3(), offset = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turned = new THREE.Quaternion();
  let shooter = 0;
  function place(now: number, dt: number) {
    const aiming = phase === 'aim' || phase === 'charge' || phase === 'flick' || phase === 'menu', portrait = camera.aspect < .85;
    if (aiming || phase === 'return') shooter = match.who;
    if (aiming) { const want = angle - clamp(angle - base, -.14, .14), k = 1 - Math.exp(-dt * 12); if (Math.abs(want - yaw) > .0004) { yaw += (want - yaw) * k; dirty = shadows = true; } }
    // 0 = mirando, 1 = acompanhando a burquinha
    const travel = aiming ? 0 : phase === 'return' ? 1 - ease(clamp((now - since) / 620)) : phase === 'fly' ? ease(clamp((now - since) / 620)) : 1;
    const away = phase === 'fly' ? ease(clamp((now - since - 150) / 330)) : travel;
    rig.position.set(origin.x, origin.y, origin.z); rig.rotation.y = -yaw; wrist.rotation.y = -(angle - yaw) * .55 - shake;
    const snap = phase === 'fly' ? Math.min(1, (now - since) / 45) * (1 - ease(clamp((now - since - 120) / 300))) : 0, squeeze = phase === 'charge' ? power : phase === 'flick' ? power * (1 - clamp((now - since) / 55)) : 0;
    hand.pose(squeeze, snap); const nervous = firm ? 0 : clamp((squeeze - CALM) / (1 - CALM)) * gentle, tremble = (squeeze * .035 + nervous * .06) * Math.sin(now * .046);
    wrist.position.set(9 * away + tremble, -4.5 * away, 20 * away + .55 * squeeze); hand.root.visible = away < .995; if (phase === 'fly' && now - since < 700) shadows = true;

    // Bolinhas: da simulação enquanto há um teco em curso, da partida no resto do tempo
    balls.forEach(m => m.mesh.visible = false);
    if (round) {
      // Na mão ela tem o tamanho da pegada; em voo chega ao tamanho de jogo, igual ao das burquinhas comuns.
      const grown = clamp((now - since) / 160), live = round;
      match.ids.forEach((id, body) => {
        const { mesh } = balls[id], p = live.position(body), q = live.bodies[body].rotation(); mesh.visible = true; mesh.position.set(p.x, p.y, p.z); mesh.quaternion.set(q.x, q.y, q.z, q.w).multiply(spin[id]);
        mesh.scale.setScalar(body || phase !== 'fly' ? live.radii[body] : shooterRadius + (SHOOTER_RADIUS - shooterRadius) * grown);
      });
    } else {
      const ground = (id: number, x: number, z: number, r: number) => { const { mesh } = balls[id]; mesh.visible = true; mesh.position.set(x, height(x, z) + r, z); mesh.scale.setScalar(r); };
      for (const m of match.inRing) ground(PLAYERS.length + m.id, m.x, m.z, m.radius);
      const held = aiming || phase === 'return'; match.rest.forEach((s, p) => { if (s && !(held && p === match.who)) ground(p, s.x, s.z, SHOOTER_RADIUS); });
      if (held) { const { mesh } = balls[match.who]; mesh.visible = true; mesh.position.copy(offset.set(tremble, gripCenter.y, .55 * squeeze)).applyAxisAngle(up, -yaw).add(rig.position); mesh.scale.setScalar(shooterRadius * (phase === 'return' ? Math.max(.001, 1 - travel) : 1)); mesh.quaternion.copy(turned.setFromAxisAngle(up, -yaw)); }
    }
    let used = 0; for (const { mesh, glow } of balls) if (mesh.visible) { const p = mesh.position; shared.marbles.value[used].set(p.x, p.y, p.z, mesh.scale.x); shared.glass.value[used++].copy(glow); } shared.marbleCount.value = used;

    // Linha de mira: pontos no chão até perto da primeira bolinha
    const guide = phase === 'aim' || phase === 'charge', sin = Math.sin(angle + shake), cos = Math.cos(angle + shake); let hit = 34;
    if (guide) for (const o of match.others()) { const dx = o.x - origin.x, dz = origin.z - o.z, along = dx * sin + dz * cos, side = Math.abs(dx * cos - dz * sin); if (side < o.radius + SHOOTER_RADIUS && along > 0) hit = Math.min(hit, along - o.radius); }
    dots.forEach((d, i) => { const t = 3.4 + Math.max(1, hit - 5.2) * (i + .3) / dots.length, x = origin.x + sin * t, z = origin.z - cos * t; d.visible = guide && room(x, z) > .6; d.position.set(x, height(x, z) + .14, z); d.scale.setScalar(.62 + .55 * Math.min(1, i / 3)); });
    // Câmera
    camera.fov = portrait ? 74 : REF_FOV; camera.updateProjectionMatrix();
    camPos.set(-gripCenter.x, EYE, -gripCenter.z); if (portrait) camPos.add(offset.set(-1.2, 9, 12)); else if (camera.aspect < 1.4) camPos.add(offset.set(-.8, 3.5, 5));
    const s = balls[shooter].mesh.position, chase = phase === 'fly' || phase === 'rest', d = chase ? clamp((s.x - origin.x) * Math.sin(yaw) + (origin.z - s.z) * Math.cos(yaw), 0, 60) : phase === 'result' || phase === 'end' ? follow.z : 0;
    follow.z += (d - follow.z) * (1 - Math.exp(-dt * 4)); if (aiming) follow.z = 0; if (Math.abs(d - follow.z) > .05) dirty = true;
    camPos.y += 9 * travel; camPos.z -= follow.z * .30 * travel;
    const pitch = (portrait ? PITCH + .035 : PITCH) + .06 * travel;
    camPos.applyAxisAngle(up, -yaw).add(rig.position); camTo.set(0, -Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, (portrait ? .03 : 0) - yaw); camera.position.copy(camPos); camera.lookAt(camTo.add(camPos));
    if (query.has('camera')) { const [x, y, z] = query.get('camera')!.split(',').map(Number); camera.position.set(x, y, z); camera.lookAt(0, 4, -22); }
    if (query.has('crop')) { const [x, y, w, h] = query.get('crop')!.split(',').map(Number); camera.setViewOffset(1672, 941, x, y, w, h); }
    sun.target.position.set(origin.x + 2 * Math.sin(-yaw), 0, origin.z + 2 * Math.cos(yaw)); sun.position.copy(SUN).multiplyScalar(100).add(sun.target.position);
  }
  let slow = 0, frames = 0;
  function frame(now: number) {
    const dt = Math.min(.08, (now - before) / 1000); before = now; update(now, dt); place(now, dt);
    if (dirty) {
      dirty = false; if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false; }
      renderer.render(scene, camera); frames++;
      // Resolução adaptativa enquanto há movimento contínuo
      if (phase === 'charge' || phase === 'fly') { slow = slow * .92 + dt * 1000 * .08; if (frames > 45 && slow > 24 && ratio > .55) { ratio = Math.max(.55, ratio - .12); frames = 0; slow = 16; resize(); } }
      const p = balls[shooter].mesh.position; Object.assign(loading.dataset, { ballX: p.x.toFixed(2), ballY: p.y.toFixed(2), ballZ: p.z.toFixed(2), angle: angle.toFixed(3), power: power.toFixed(2), triangles: String(renderer.info.render.triangles), calls: String(renderer.info.render.calls) });
    }
    requestAnimationFrame(frame);
  }
  if (query.has('debug')) Object.assign(window, { teco: { scene, renderer, camera, hand, sun, get match() { return match; }, turn: () => { turn(); show(null); resume = null; phase = 'aim'; hud(); } } });
  turn(); show('menu'); hud(); resize(); before = performance.now(); place(before, 0); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  loading.dataset.result = 'ok'; requestAnimationFrame(frame);
}
run().catch(error => { loading.dataset.result = 'error'; loading.querySelector('span')!.textContent = 'Não foi possível abrir a cena 3D neste aparelho.'; console.error(error); });
