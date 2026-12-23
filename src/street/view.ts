import * as THREE from 'three';

/**
 * Câmera de referência, calibrada sobre a composição aprovada (1672×941).
 * A mesma projeção posiciona as articulações da mão: cada marco é (pixel x, pixel y, profundidade em cm).
 * Unidades da cena em centímetros; y=0 é o chão, -z é a direção do teco.
 */
export const REF_W = 1672, REF_H = 941, FOCAL = 720, HORIZON = 180;
export const PITCH = Math.atan((REF_H / 2 - HORIZON) / FOCAL);
const c = Math.cos(PITCH), s = Math.sin(PITCH);
/** Altura do olho: a base da mão (850, 903) toca o chão a 18 cm da câmera. */
export const EYE = 18 * (((903 - REF_H / 2) / FOCAL) * c + s);
export const REF_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(REF_H / 2 / FOCAL));

export function rayAt(px: number, py: number, out = new THREE.Vector3()) {
  const u = (px - REF_W / 2) / FOCAL, v = -(py - REF_H / 2) / FOCAL;
  return out.set(u, v * c - s, -v * s - c);
}
export function at(px: number, py: number, depth: number) {
  return rayAt(px, py).multiplyScalar(depth).add(new THREE.Vector3(0, EYE, 0));
}
/** Interseção com o plano do chão. */
export function groundAt(px: number, py: number) {
  const r = rayAt(px, py);
  return r.multiplyScalar(-EYE / r.y).add(new THREE.Vector3(0, EYE, 0));
}
export function project(p: THREE.Vector3) {
  const y = p.y - EYE, depth = -y * s - p.z * c, up = y * c - p.z * s;
  return { x: REF_W / 2 + FOCAL * p.x / depth, y: REF_H / 2 - FOCAL * up / depth, depth };
}
/** Profundidade de um ponto à distância `d` do olho, na altura y. */
export const depthAt = (d: number, y = 0) => (EYE - y) * s + d * c;
/** Raio em cm que ocupa `px` pixels na profundidade dada. */
export const size = (px: number, depth: number) => px * depth / FOCAL;
