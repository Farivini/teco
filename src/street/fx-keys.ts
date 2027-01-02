/**
 * Efeitos de imagem, todos ligados. Os quatro primeiros são de 25/12; `cor`, `rastro` e `fachos`, de 01/01; `rua` (coisas na calçada) e `batida` (faísca, câmera lenta e mola), `marca` (risco na terra) e `boia` (poeira no sol), de 02/01. Para comparar, pelo endereço: `?fx=nada` ou só alguns, `?fx=sol,caustica`.
 * Separado de fx.ts para light.ts poder ler sem importar em círculo.
 */
export const EFFECTS = ['sol', 'caustica', 'poeira', 'nevoa', 'cor', 'rastro', 'fachos', 'rua', 'batida', 'marca', 'boia'] as const;
const asked = (new URLSearchParams(globalThis.location?.search ?? '').get('fx') ?? 'tudo').split(',');
export const on = (name: typeof EFFECTS[number]) => asked.includes('tudo') || asked.includes(name);
