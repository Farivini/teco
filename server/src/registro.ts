/** Registro técnico. Nunca recebe nick, código de sala, chave, chat, corpo de pedido nem endereço de rede. */
export function anota(evento:string,dados:Record<string,string|number|boolean>={}){console.log(JSON.stringify({evento,...dados}));}
/** Só o tipo do erro e o código do SQLite: a mensagem inteira pode repetir um pedaço do que a pessoa mandou. */
export function tipo(e:unknown){return e instanceof Error?e.name+(/\bSQLITE_[A-Z_]+/.exec(e.message)?.[0]??''):'desconhecido';}
