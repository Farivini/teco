/**
 * Contas de seno, ângulo e distância feitas só com + - * / e raiz, que o padrão IEEE 754 obriga todo aparelho a arredondar igual.
 * Math.sin e companhia podem mudar a última casa de um navegador para outro. Coeficientes do fdlibm (Sun, 1993; livre com aviso).
 */
const P1 = 1.57079632673412561417, P1T = 6.07710050650619224932e-11, HALF = Math.PI / 2;
const ks = (x: number) => { const z = x * x; return x + x * z * (-1.66666666666666324348e-01 + z * (8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10))))); };
const kc = (x: number) => { const z = x * x; return 1 - z / 2 + z * z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05 + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11))))); };
const turn = (x: number, shift: number) => { const n = Math.round(x / HALF), r = x - n * P1 - n * P1T, q = n + shift & 3; return q === 0 ? ks(r) : q === 1 ? kc(r) : q === 2 ? -ks(r) : -kc(r); };
export const sin = (x: number) => turn(x, 0), cos = (x: number) => turn(x, 1);
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
const small = (x: number) => { const z = x * x; let s = 0; for (let i = 10; i >= 0; i--) s = AT[i] + z * s; return x - x * z * s; };
/** Reduz a |t| <= 0,42 com atan(x) = pi/4 + atan((x-1)/(x+1)). */
const atan01 = (x: number) => x > .4375 ? Math.PI / 4 + small((x - 1) / (x + 1)) : small(x);
export function atan2(y: number, x: number) {
  const a = Math.abs(x), b = Math.abs(y); if (!a && !b) return 0; let t = b <= a ? atan01(b / a) : HALF - atan01(a / b); if (x < 0) t = Math.PI - t; return y < 0 ? -t : t;
}
export const asin = (x: number) => atan2(x, Math.sqrt((1 - x) * (1 + x)));
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
