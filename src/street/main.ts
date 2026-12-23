import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { bakeAll } from './bake.ts';
import { environment, shared, SUN, useBaked } from './light.ts';
import { createGround, RING } from './ground.ts';
import { createMarble, type Glass } from './marble.ts';
import { ARM_AXIS, gripCenter, shooterRadius, StreetHand, WRIST_AT } from './hand.ts';
import { height } from './field.ts';
import { nailMaterial, skinMaterial } from './skin.ts';
import { createScenery } from './scenery.ts';
import { deal, Round, SHOOTER_RADIUS, SHOTS, TICK, type Vec } from './round.ts';
import * as sound from './sound.ts';
import { EYE, PITCH, REF_FOV } from './view.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view'), loading = $('loading'), query = new URLSearchParams(location.search);
const SHOOTER: Glass = { tint: 0x3fbba6, ribbon: 0xf6eeb8, clear: .85, tilt: 1.25, wave: .42, glow: .8 };
const LOOKS: Glass[] = [
  { tint: 0xffc61a, ribbon: 0xd42408, clear: .62, tilt: .95, wave: .34, glow: 1 },
  { tint: 0x1f9420, ribbon: 0xf3efd2, clear: .95, tilt: -.12, wave: .42, glow: .9 },
  { tint: 0x1a4ce0, ribbon: 0xf4f1ea, clear: .95, tilt: .05, wave: .36, glow: 1 },
  { tint: 0x8fbdf2, ribbon: 0xf6f3ec, second: 0x2c62c8, clear: .55, tilt: .42, wave: .30, glow: .75 },
  { tint: 0xe52412, ribbon: 0xf8e6da, clear: .85, tilt: .38, wave: .18, glow: 1 },
  { tint: 0xb9efb0, ribbon: 0x3cc824, second: 0xeaf6dc, clear: .50, tilt: .35, wave: .40, glow: .7 },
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
  const marbles = [SHOOTER, ...LOOKS].map(createMarble); marbles.forEach(m => scene.add(m.mesh));
  marbles.forEach((m, i) => shared.glass.value[i].copy(m.glow));
  const dots = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: i ? .96 : .6, toneMapped: false, fog: false, depthWrite: false })); scene.add(m); return m; });
  await RAPIER.init();

  const camera = new THREE.PerspectiveCamera(REF_FOV, 1, 1, 9000), start: Vec = { x: gripCenter.x, y: gripCenter.y, z: gripCenter.z };
  let seed = query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 1e9);
  const newRound = () => new Round(start, SHOOTER_RADIUS, deal(seed++, LOOKS.length, RING), RING);
  type Phase = 'aim' | 'charge' | 'flick' | 'fly' | 'rest' | 'return' | 'end';
  let round = newRound(), phase: Phase = 'aim', origin: Vec = { ...start }, from: Vec = { ...start };
  let angle = 0, yaw = 0, base = 0, press = 0, pressAngle = 0, downX = 0, power = 0, since = 0, last = 0, acc = 0, pointer: number | null = null, dirty = true, shadows = true, clearAt = 0, ratio = 1;
  const follow = new THREE.Vector3(), message = (text: string, ms = 1000) => { $('message').textContent = text; clearAt = performance.now() + ms; };

  function hud() {
    dirty = true; const aiming = phase === 'aim' || phase === 'charge' || phase === 'return';
    $('score').textContent = String(round.points); $('count').textContent = `${Math.min(SHOTS, round.shots + (aiming ? 1 : 0))}/${SHOTS}`;
    [...$('pips').children].forEach((p, i) => p.classList.toggle('used', i < round.shots));
    $('hint').style.opacity = phase === 'aim' && round.shots === 0 ? '1' : '0'; loading.dataset.phase = phase; loading.dataset.shots = String(round.shots); loading.dataset.points = String(round.points);
  }
  function gauge() { $('power').style.transform = `scaleX(${power})`; $('power').parentElement!.setAttribute('aria-valuenow', String(Math.round(power * 100))); }
  function reset() {
    round.free(); round = newRound(); origin = { ...start }; phase = 'aim'; yaw = base = 0; angle = round.center(start); power = 0; pointer = null; shadows = true;
    marbles.forEach(m => m.mesh.quaternion.identity()); $('end').hidden = true; message('', 0); gauge(); hud(); sound.rolling(0);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((coarse ? 1.5e6 : 3.2e6) / (w * h))) * ratio); renderer.setSize(w, h, false); camera.aspect = w / h; dirty = true;
  }
  function aimBy(e: PointerEvent) { const dx = (e.clientX - downX) / Math.min(innerWidth, 900); angle = clamp(pressAngle + dx * (.55 + Math.abs(dx) * 1.3), -.95, .95); }
  const charged = (now: number) => clamp((now - press) / 1100);
  function begin() { sound.wake(); phase = 'charge'; press = performance.now(); pressAngle = angle; power = 0; hud(); }
  function shoot() { power = Math.max(.05, charged(performance.now())); phase = 'flick'; since = performance.now(); gauge(); hud(); }
  canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || pointer !== null || phase !== 'aim') return; pointer = e.pointerId; canvas.setPointerCapture(pointer); downX = e.clientX; begin(); });
  canvas.addEventListener('pointermove', e => { if (pointer === e.pointerId && phase === 'charge') { aimBy(e); dirty = true; } });
  canvas.addEventListener('pointerup', e => { if (pointer !== e.pointerId) return; pointer = null; if (phase === 'charge') { aimBy(e); shoot(); } });
  const cancel = () => { pointer = null; if (phase === 'charge') { phase = 'aim'; angle = pressAngle; power = 0; gauge(); hud(); shadows = true; } };
  canvas.addEventListener('pointercancel', cancel); canvas.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) cancel(); }); addEventListener('blur', cancel);
  addEventListener('keydown', e => { if (e.target instanceof HTMLButtonElement) return; if (e.key === ' ' && !e.repeat && phase === 'aim') { e.preventDefault(); begin(); } if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (phase === 'aim' || phase === 'charge')) { angle = clamp(angle + (e.key === 'ArrowLeft' ? -.02 : .02), -.95, .95); dirty = true; } });
  addEventListener('keyup', e => { if (e.key === ' ' && phase === 'charge' && pointer === null) { e.preventDefault(); shoot(); } });
  $('reset').onclick = reset; $('again').onclick = reset; $('sound').onclick = () => $('sound').setAttribute('aria-pressed', String(sound.toggle()));
  addEventListener('resize', resize); canvas.addEventListener('webglcontextrestored', () => location.reload());

  function update(now: number, dt: number) {
    if (phase === 'charge') { power = charged(now); gauge(); dirty = shadows = true; }
    else if (phase === 'flick') {
      dirty = shadows = true;
      if (now - since > 55) { round.fire(origin, angle, power); sound.flick(power); from = { ...origin }; phase = 'fly'; since = now; acc = 0; hud(); }
    } else if (phase === 'fly') {
      dirty = true; acc += dt; while (acc >= TICK && round.running) { round.step(); acc -= TICK; }
      for (const h of round.hits.splice(0)) if (h.type === 'glass') sound.glass(h.speed); else if (h.type === 'stone') sound.stone(h.speed); else { sound.goal(h.combo); message(h.combo > 1 ? `Combo ×${h.combo}  +${h.combo * 100}` : '+100'); hud(); }
      sound.rolling(round.running ? round.speed(0) : 0);
      if (!round.running && now - since > 700) { phase = 'rest'; since = now; power = 0; gauge(); hud(); }
    } else if (phase === 'rest' && now - since > 550) {
      if (round.over) { phase = 'end'; const out = LOOKS.length - round.remaining; $('total').textContent = `${round.points} pts`; $('summary').textContent = `${out} de ${LOOKS.length} fora do círculo em ${round.shots} ${round.shots === 1 ? 'teco' : 'tecos'}`; $('end').hidden = false; $('again').focus({ preventScroll: true }); }
      else { origin = round.next(); base = angle = round.center(origin); yaw = origin.x === start.x && origin.z === start.z ? 0 : angle; phase = 'return'; since = now; }
      hud();
    } else if (phase === 'return') { dirty = shadows = true; if (now - since > 620) { phase = 'aim'; hud(); } }
    if (clearAt && now > clearAt) { $('message').textContent = ''; clearAt = 0; }
  }
  const camPos = new THREE.Vector3(), camTo = new THREE.Vector3(), offset = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function place(now: number, dt: number) {
    const aiming = phase === 'aim' || phase === 'charge' || phase === 'flick', portrait = camera.aspect < .85;
    if (aiming) { const want = angle - clamp(angle - base, -.14, .14), k = 1 - Math.exp(-dt * 12); if (Math.abs(want - yaw) > .0004 && (phase === 'charge' || base)) { yaw += (want - yaw) * k; dirty = shadows = true; } }
    // 0 = mirando, 1 = acompanhando a burquinha
    const travel = aiming ? 0 : phase === 'return' ? 1 - ease(clamp((now - since) / 620)) : phase === 'fly' ? ease(clamp((now - since) / 620)) : 1;
    const away = phase === 'fly' ? ease(clamp((now - since - 150) / 330)) : travel;
    rig.position.set(origin.x, height(origin.x, origin.z), origin.z); rig.rotation.y = -yaw; wrist.rotation.y = -(angle - yaw) * .55;
    const snap = phase === 'fly' ? Math.min(1, (now - since) / 45) * (1 - ease(clamp((now - since - 120) / 300))) : 0, squeeze = phase === 'charge' ? power : phase === 'flick' ? power * (1 - clamp((now - since) / 55)) : 0;
    hand.pose(squeeze, snap); const tremble = squeeze * .035 * Math.sin(now * .046);
    wrist.position.set(9 * away + tremble, -4.5 * away, 20 * away + .55 * squeeze); hand.root.visible = away < .995; if (phase === 'fly' && now - since < 700) shadows = true;
    // Na mão ela tem o tamanho da pegada; em voo chega ao tamanho de jogo, igual ao das burquinhas comuns.
    const grown = phase === 'fly' ? clamp((now - since) / 160) : 1;
    marbles.forEach((m, i) => {
      const held = i === 0 && (aiming || phase === 'return'), body = round.bodies[i]; m.mesh.visible = held || body.isEnabled();
      if (held) { m.mesh.position.copy(offset.set(tremble, start.y, .55 * squeeze)).applyAxisAngle(up, -yaw).add(rig.position); m.mesh.scale.setScalar(shooterRadius * (phase === 'return' ? Math.max(.001, 1 - travel) : 1)); if (phase === 'return') m.mesh.quaternion.identity(); }
      else if (m.mesh.visible) { const p = round.position(i), q = body.rotation(); m.mesh.position.set(p.x, p.y, p.z); m.mesh.quaternion.set(q.x, q.y, q.z, q.w); m.mesh.scale.setScalar(i ? round.radii[i] : shooterRadius + (SHOOTER_RADIUS - shooterRadius) * grown); }
      const s = m.mesh.position; shared.marbles.value[i].set(s.x, m.mesh.visible ? s.y : -500, s.z, m.mesh.scale.x);
    });
    // Linha de mira: pontos no chão até perto do primeiro alvo
    let hit = 34; for (let i = 1; i < round.bodies.length; i++) { if (round.out[i]) continue; const p = round.position(i), dx = p.x - origin.x, dz = origin.z - p.z, along = dx * Math.sin(angle) + dz * Math.cos(angle), side = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)); if (side < round.radii[i] + SHOOTER_RADIUS && along > 0) hit = Math.min(hit, along - round.radii[i]); }
    dots.forEach((d, i) => { d.visible = phase === 'aim' || phase === 'charge'; const t = 3.4 + (hit - 5.2) * (i + .3) / dots.length; const x = origin.x + Math.sin(angle) * t, z = origin.z - Math.cos(angle) * t; d.position.set(x, height(x, z) + .14, z); d.scale.setScalar(.62 + .55 * Math.min(1, i / 3)); });
    // Câmera
    camera.fov = portrait ? 74 : REF_FOV; camera.updateProjectionMatrix();
    camPos.set(-gripCenter.x, EYE, -gripCenter.z); if (portrait) camPos.add(offset.set(-1.2, 9, 12)); else if (camera.aspect < 1.4) camPos.add(offset.set(-.8, 3.5, 5));
    const s = marbles[0].mesh.position, d = phase === 'fly' || phase === 'rest' || phase === 'end' ? clamp(origin.z - s.z, 0, 60) : 0; follow.z += (d - follow.z) * (1 - Math.exp(-dt * 4)); if (aiming) follow.z = 0; if (Math.abs(d - follow.z) > .05) dirty = true;
    camPos.y += 9 * travel; camPos.z -= follow.z * .30 * travel;
    const pitch = (portrait ? PITCH + .035 : PITCH) + .06 * travel;
    camPos.applyAxisAngle(up, -yaw).add(rig.position); camTo.set(0, -Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, (portrait ? .03 : 0) - yaw); camera.position.copy(camPos); camera.lookAt(camTo.add(camPos));
    if (query.has('camera')) { const [x, y, z] = query.get('camera')!.split(',').map(Number); camera.position.set(x, y, z); camera.lookAt(0, 4, -22); }
    if (query.has('crop')) { const [x, y, w, h] = query.get('crop')!.split(',').map(Number); camera.setViewOffset(1672, 941, x, y, w, h); }
    sun.target.position.set(origin.x, 0, origin.z + 2); sun.position.copy(SUN).multiplyScalar(100).add(sun.target.position);
  }
  let slow = 0, frames = 0;
  function frame(now: number) {
    const dt = Math.min(.08, (now - last) / 1000); last = now; update(now, dt); place(now, dt);
    if (dirty) {
      dirty = false; if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false; }
      renderer.render(scene, camera); frames++;
      // Resolução adaptativa enquanto há movimento contínuo
      if (phase === 'charge' || phase === 'fly') { slow = slow * .92 + dt * 1000 * .08; if (frames > 45 && slow > 24 && ratio > .55) { ratio = Math.max(.55, ratio - .12); frames = 0; slow = 16; resize(); } }
      const p = marbles[0].mesh.position; Object.assign(loading.dataset, { ballX: p.x.toFixed(2), ballY: p.y.toFixed(2), ballZ: p.z.toFixed(2), angle: angle.toFixed(3), power: power.toFixed(2), triangles: String(renderer.info.render.triangles), calls: String(renderer.info.render.calls) });
    }
    requestAnimationFrame(frame);
  }
  if (query.has('debug')) Object.assign(window, { teco: { scene, renderer, camera, hand, sun } });
  reset(); resize(); last = performance.now(); place(last, 0); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  loading.dataset.result = 'ok'; requestAnimationFrame(frame);
}
run().catch(error => { loading.dataset.result = 'error'; loading.querySelector('span')!.textContent = 'Não foi possível abrir a cena 3D neste aparelho.'; console.error(error); });
