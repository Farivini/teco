/** Tremor da mão com força demais, e a Mão Firme, o especial que o dispensa. Sem dependência de tela. */
export const CALM = .4, SWAY = 8 * Math.PI / 180;
/** De pé a força só escolhe a distância: o tremor começa mais tarde e é menor. */
export const calm = (standing = false) => standing ? .5 : CALM;
const most = (standing: boolean) => standing ? SWAY / 2 : SWAY;
/**
 * Desvio da mira (rad) neste instante. Quanto mais força, menos precisão (regra de Vinicius): nada até 40%, uns ±3,5° a 75% e
 * ±8° com tudo. É um balanço regular e à vista: a mão desliza de lado, e o teco sai exatamente para onde ela aponta ao soltar. Nada é sorteado.
 * `power` é o esforço: a força dividida pelo que a mão alcança agora. Mão cansada no limite dela treme como a descansada com tudo.
 */
export function sway(power: number, seconds: number, ease = 1, standing = false) {
  const k = Math.max(0, Math.min(1, (power - calm(standing)) / (1 - calm(standing)))); if (!k) return 0;
  return most(standing) * ease * k ** 1.5 * (.78 * Math.sin(seconds * 8.2) + .22 * Math.sin(seconds * 13.7 + .6));
}
/**
 * Cansaço da mão, de 0 a 1 (regra de Vinicius): teco forte cansa, e a mão cansada não chega mais à força toda. Não basta fugir do
 * máximo: quem joga sempre a 75% também vai perdendo força. Teco até `from` descansa. Medido em checks/street-balance.test.ts.
 */
export const TIRE = { from: .5, gain: 1, rest: .1, easy: .13, loss: .6 };
export function tire(tired: number, power: number, standing = false) {
  const effort = standing ? power * .7 : power, strain = Math.max(0, effort - TIRE.from) / (1 - TIRE.from);
  return Math.round(Math.max(0, Math.min(1, tired - TIRE.rest - (strain ? 0 : TIRE.easy) + strain * TIRE.gain)) * 1e3) / 1e3;
}
/** A maior força que a mão alcança com este cansaço. */
export const reach = (tired: number) => 1 - TIRE.loss * tired;
/** Tecos certeiros para encher a barra. */
export const FULL = 3;
/** Mão Firme: jogadeira mais pesada e força máxima (m/s) contida, que não passa por cima. Medido em checks/street-balance.test.ts. */
export const FIRM = { heavy: 2.4, fast: 6 };
