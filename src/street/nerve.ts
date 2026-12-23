/** Tremor da mão com força demais, e a Mão Firme, o especial que o dispensa. Sem dependência de tela. */
export const CALM = .75, SWAY = 2 * Math.PI / 180;
/** De pé, sem apoio, a mão começa a tremer antes. */
export const calm = (standing = false) => standing ? .5 : CALM;
/**
 * Desvio da mira (rad) neste instante. Zero até 75% de força (50% de pé); depois cresce até ±2°. É um balanço regular e à
 * vista: a mão desliza de lado, e o teco sai exatamente para onde ela aponta ao soltar. Nada é sorteado.
 */
export function sway(power: number, seconds: number, ease = 1, standing = false) {
  const k = Math.max(0, Math.min(1, (power - calm(standing)) / (1 - calm(standing)))); if (!k) return 0;
  return SWAY * ease * k * (.78 * Math.sin(seconds * 8.2) + .22 * Math.sin(seconds * 13.7 + .6));
}
/** Tecos certeiros para encher a barra. */
export const FULL = 3;
/** Mão Firme: jogadeira mais pesada e força máxima (m/s) contida, que não passa por cima. Medido em checks/street-balance.test.ts. */
export const FIRM = { heavy: 3, fast: 6 };
