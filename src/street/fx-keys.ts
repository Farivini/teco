/**
 * Chaves dos efeitos de imagem em teste, pelo endereço: `?fx=sol,caustica`, `?fx=tudo`. Sem `fx`, o jogo de sempre.
 * Separado de fx.ts para light.ts poder ler sem importar em círculo.
 */
export const EFFECTS = ['sol', 'caustica', 'poeira', 'nevoa'] as const;
const asked = (new URLSearchParams(globalThis.location?.search ?? '').get('fx') ?? '').split(',');
export const on = (name: typeof EFFECTS[number]) => asked.includes('tudo') || asked.includes(name);
