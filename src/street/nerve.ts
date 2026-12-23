/** Tremor da mão com força demais, e a Mão Firme, o especial que o dispensa. Sem dependência de tela. */
export const CALM = .75, SWAY = 3.4 * Math.PI / 180;
/**
 * Desvio da mira (rad) neste instante. Zero até 75% de força; depois cresce até ±3,4°. É um balanço regular e à vista:
 * a linha de mira acompanha, e o teco sai exatamente para onde ela aponta ao soltar. Nada é sorteado.
 */
export function sway(power: number, seconds: number, ease = 1) {
  const k = Math.max(0, Math.min(1, (power - CALM) / (1 - CALM))); if (!k) return 0;
  return SWAY * ease * k * (.78 * Math.sin(seconds * 8.2) + .22 * Math.sin(seconds * 13.7 + .6));
}
/** Tecos certeiros para encher a barra. */
export const FULL = 3;
/** Mão Firme: sai rasteiro (toca o chão a tantos cm; do meio-fio, sai como um teco comum) e a jogadeira pesa mais. Medido em checks/street-balance.test.ts. */
export const FIRM = { low: 12, heavy: 3 };
