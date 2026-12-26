import * as THREE from 'three';
import { height, RING } from './field.ts';
/**
 * Câmera de quem assiste: fica sempre do mesmo lado da rua, gira pouco e enquadra a jogadeira da vez junto com o círculo, para as
 * bolinhas aparecerem grandes e ninguém se perder quando a vez muda. Desliza de onde a câmera estava; só desenho, não toca na partida.
 */
type Point = [x: number, z: number, room: number];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Inclinação, quanto acompanha o lado de onde se joga, giro fixo e campo de visão vertical (graus). Em pé o teco corre de baixo para cima; deitado, atravessa a tela. */
const LENS = { portrait: { pitch: .66, follow: .8, turn: 0, fov: 50 }, landscape: { pitch: .5, follow: 1, turn: .95, fov: 36 } };

export function createWatchCamera(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
  let yaw = 0, fov = 50, inside = false; const pos = new THREE.Vector3(), turned = new THREE.Quaternion(), goal = new THREE.Quaternion(), v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), front = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Matrix4();
  /** A menor distância em que todos os pontos cabem na parte livre da tela, fora do placar e dos botões. */
  function frame(points: Point[], pitch: number, view: number, tall: boolean) {
    const w = canvas.clientWidth, h = canvas.clientHeight, focal = h / 2 / Math.tan(view * Math.PI / 360), top0 = tall ? 150 : 84, low = tall ? 124 : 72;
    front.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); right.set(Math.cos(yaw), 0, Math.sin(yaw)); up.crossVectors(right, front);
    const R = (w / 2 - 14) / focal, T = (h / 2 - top0) / focal, B = (h / 2 - low) / focal; let l = -Infinity, r = -Infinity, t = -Infinity, b = -Infinity;
    for (const [x, z, room] of points) { v.set(x, height(x, z), z); const a = v.dot(right), c = v.dot(up), d = v.dot(front); r = Math.max(r, a + room - R * d); l = Math.max(l, -a + room - R * d); t = Math.max(t, c + room - T * d); b = Math.max(b, -c + room - B * d); }
    const dx = -(l + r) / (2 * R), dy = -(t + b) / (T + B), depth = Math.min(dx, dy), x = dx <= dy ? r + R * depth : (r - l) / 2, y = dy <= dx ? t + T * depth : (t + T * depth - b - B * depth) / 2;
    want.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(front, depth); if (want.y < 26) want.addScaledVector(front, (want.y - 26) / Math.sin(pitch));
  }
  return {
    leave: () => { inside = false; },
    /** `me`: jogadeira da vez; `speed`: quanto ela anda em um terço de segundo, com o teco em curso. Devolve se a imagem ainda está andando. */
    place(me: { x: number; z: number }, speed: { x: number; z: number } | null, dt: number, from: { pos: THREE.Vector3; turned: THREE.Quaternion; fov: number }) {
      const tall = canvas.clientHeight > canvas.clientWidth, lens = tall ? LENS.portrait : LENS.landscape;
      const enter = !inside; if (enter) { inside = true; pos.copy(from.pos); turned.copy(from.turned); fov = from.fov; }
      if (!speed) { // parado, escolhe o lado que gira menos; com a bolinha rolando, não gira
        const side = Math.atan2(RING.x - me.x, me.z - RING.z), all = [side, side + Math.PI].flatMap(a => lens.turn ? [wrap(a + lens.turn), wrap(a - lens.turn)] : [wrap(a) * lens.follow]), near = all.filter(a => Math.abs(a) < 1.5);
        const base = enter ? 0 : yaw, to = (near.length ? near : all).reduce((a, b) => Math.abs(b - base) < Math.abs(a - base) ? b : a); yaw = enter ? to : yaw + (to - yaw) * (1 - Math.exp(-dt * 3.4));
      }
      const points: Point[] = [[me.x, me.z, 7]]; if (speed) points.push([me.x + clamp(speed.x, -60, 60), me.z + clamp(speed.z, -60, 60), 5]);
      for (let i = 0; i < 10; i++) points.push([RING.x + Math.cos(i * .628) * RING.radius, RING.z + Math.sin(i * .628) * RING.radius, 2]);
      frame(points, lens.pitch, lens.fov, tall); const k = 1 - Math.exp(-dt * (speed ? 4.2 : 3.4)), far = pos.distanceTo(want);
      pos.lerp(want, k); goal.setFromRotationMatrix(look.lookAt(v.set(0, 0, 0), front, THREE.Object3D.DEFAULT_UP)); const off = turned.angleTo(goal); turned.slerp(goal, 1 - Math.exp(-dt * 5)); fov += (lens.fov - fov) * k;
      camera.position.copy(pos); camera.quaternion.copy(turned); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return far > .15 || off > .002 || Math.abs(fov - lens.fov) > .05;
    },
  };
}
