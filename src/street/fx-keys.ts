/**
 * Efeitos de imagem, todos ligados desde 25/12. Para comparar, pelo endereço: `?fx=nada` ou só alguns, `?fx=sol,caustica`.
 * Separado de fx.ts para light.ts poder ler sem importar em círculo.
 */
export const EFFECTS = ['sol', 'caustica', 'poeira', 'nevoa'] as const;
const asked = (new URLSearchParams(globalThis.location?.search ?? '').get('fx') ?? 'tudo').split(',');
export const on = (name: typeof EFFECTS[number]) => asked.includes('tudo') || asked.includes(name);
