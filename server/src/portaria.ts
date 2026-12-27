// Global, SQLite-backed authority for online nicks and purse accounting.
// Only the Worker/Sala may invoke the reserve/settle/release endpoints.
import { anota, tipo } from './registro.ts';
type Env = { DONO?: string };
type NickRow = { id: string; nick: string; hash: string; marbles: number; wins: number; empty: string | null };
type PublicProfile = { nick: string; marbles: number; wins: number };
type LeaseRow = { id: string; profiles: string; stake: number; friendly: number; expires: number; status: string; result: string | null };
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = () => DAY.format(new Date());
const FIRST = 5, LEASE = 45 * 60_000, HOUR = 3_600_000, WEEK = 7 * 24 * HOUR;
/** Tetos de novidade por dia: contra abuso, não contra quem já joga. Nick existente entra sempre. Para crescer, é só subir aqui. */
export const DAILY = { nicks: 300, nicksPerClient: 30, rooms: 300 };
const clientOk = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{64}$/.test(id);
const cards: Record<string, number> = Object.freeze({ tradicional: 0, olho: 0, leitosa: 0, carambola: 0, cafezinho: 0, burcao: 0, acinho: 0, boitata: 3, boca: 7, trovoada: 15 });
const keyOk = (key: unknown): key is string => typeof key === 'string' && key.length >= 16 && key.length <= 256;
const digest = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), n => n.toString(16).padStart(2, '0')).join('');
// Both digests are 64 hexadecimal ASCII characters. Never compare raw secret strings.
function equalDigest(a: string, b: string) { let diff = a.length ^ b.length; for (let n = 0; n < 64; n++) diff |= a.charCodeAt(n) ^ b.charCodeAt(n); return diff === 0; }
function nickOf(value: unknown) {
  if (typeof value !== 'string' || value.length > 240) return '';
  const text = value.normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/gu, ' ').trim();
  const letters = Array.from(new Intl.Segmenter('pt-BR').segment(text), n => n.segment);
  return letters.length <= 12 && letters.every(l => l.length <= 20) ? text : '';
}
const idOf = (nick: string) => nick.toLocaleLowerCase('pt-BR');
const matchOk = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(id);
const error = (message: string) => ({ ok: false as const, error: message });
const code = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), n => alphabet[n & 31]).join('');
};
export class Portaria {
  private swept = 0;
  constructor(private readonly ctx: DurableObjectState, private readonly env: Env) {
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, nick TEXT NOT NULL, hash TEXT NOT NULL, marbles INTEGER NOT NULL, wins INTEGER NOT NULL, empty TEXT)');
    sql.exec('CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, profiles TEXT NOT NULL, stake INTEGER NOT NULL, friendly INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL, result TEXT)');
    sql.exec('CREATE TABLE IF NOT EXISTS leases (nick TEXT PRIMARY KEY, match_id TEXT NOT NULL REFERENCES matches(id))');
    sql.exec('CREATE TABLE IF NOT EXISTS transfers (nick TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS rate_limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS matching_status ON matches(status,expires)');
  }
  private get sql() { return this.ctx.storage.sql; }
  private transaction<T>(run: () => T): T { return this.ctx.storage.transactionSync(run); }
  private readNick(id: string) { return this.sql.exec<NickRow>('SELECT * FROM profiles WHERE id = ?', id).toArray()[0]; }
  private readMatch(id: string) { return this.sql.exec<LeaseRow>('SELECT * FROM matches WHERE id = ?', id).toArray()[0]; }
  private publicProfile(row: NickRow): PublicProfile { return { nick: row.nick, marbles: row.marbles, wins: row.wins }; }
  private isBusy(id: string) { return this.sql.exec('SELECT nick FROM leases WHERE nick = ?', id).toArray().length !== 0; }
  private clean(now = Date.now()) {
    this.sql.exec("DELETE FROM leases WHERE match_id IN (SELECT id FROM matches WHERE status = 'active' AND expires <= ?)", now);
    this.sql.exec("UPDATE matches SET status = 'expired' WHERE status = 'active' AND expires <= ?", now);
    this.sql.exec('DELETE FROM transfers WHERE expires <= ?', now);
    // Faxina pesada só de vez em quando: rodar em todo pedido gastaria a cota de leitura.
    if (now - this.swept < 600_000) return; this.swept = now;
    this.sql.exec('DELETE FROM rate_limits WHERE until <= ?', now);
    this.sql.exec("DELETE FROM matches WHERE status IN ('settled','released','expired') AND expires <= ?", now - WEEK);
  }
  private refill(row: NickRow): NickRow {
    // A live lease must retain the balance checked at reservation, even across midnight.
    if (row.marbles !== 0 || this.isBusy(row.id)) return row;
    if (row.empty === null) this.sql.exec('UPDATE profiles SET empty = ? WHERE id = ?', day(), row.id);
    else if (row.empty !== day()) this.sql.exec('UPDATE profiles SET marbles = ?, empty = NULL WHERE id = ?', FIRST, row.id);
    return this.readNick(row.id)!;
  }
  private throttle(id: string, max: number, period: number) {
    const now = Date.now();
    const prior = this.sql.exec<{count:number;until:number}>('SELECT count, until FROM rate_limits WHERE id = ?', id).toArray()[0];
    if (prior && prior.until > now) {
      if (prior.count >= max) return false;
      this.sql.exec('UPDATE rate_limits SET count = count + 1 WHERE id = ?', id);
    } else this.sql.exec('INSERT OR REPLACE INTO rate_limits VALUES (?, 1, ?)', id, now + period);
    return true;
  }
  private owned(nick: string, hash: string) {
    const row = this.readNick(idOf(nick));
    return row && equalDigest(row.hash, hash) ? this.refill(row) : undefined;
  }
  private claim(nick: string, hash: string, register: boolean, client?: string) {
    return this.transaction(() => {
      this.clean();
      let row = this.readNick(idOf(nick));
      if (!row && register) {
        if (client && !this.throttle('nick:' + client, DAILY.nicksPerClient, 24 * HOUR)) return error('Muitos nicks novos neste aparelho hoje. Tente amanhã.');
        if (!this.throttle('nicks', DAILY.nicks, 24 * HOUR)) { anota('teto-diario', { de: 'nicks' }); return error('Muita gente nova hoje. Tente amanhã.'); }
        this.sql.exec('INSERT INTO profiles VALUES (?, ?, ?, ?, 0, NULL)', idOf(nick), nick, hash, FIRST);
        row = this.readNick(idOf(nick))!;
      }
      if (!row || !equalDigest(row.hash, hash)) return error('Esse nick já pertence a outro aparelho. Escolha outro ou use o código de troca.');
      return { ok: true, profile: this.publicProfile(this.refill(row)) };
    });
  }
  private transfer(nick: string, hash: string, entered: string | undefined, enteredHash: string | undefined, generated: string, generatedHash: string) {
    return this.transaction(() => {
      this.clean();
      const id = idOf(nick);
      if (!this.throttle('transfer-global', 240, 60_000) || !this.throttle('transfer:' + id, 10, 60_000)) return error('Muitas tentativas. Espere um minuto.');
      const row = this.readNick(id);
      if (!row) return error('Nick ou código inválido.');
      if (this.isBusy(id)) return error('Termine a partida antes de trocar de aparelho.');
      if (entered !== undefined) {
        const match = this.sql.exec<{hash:string}>('SELECT hash FROM transfers WHERE nick = ?', id).toArray()[0];
        if (!match || !enteredHash || !equalDigest(enteredHash, match.hash)) return error('Nick ou código inválido.');
        this.sql.exec('DELETE FROM transfers WHERE nick = ?', id);
        this.sql.exec('UPDATE profiles SET hash = ? WHERE id = ?', hash, id);
        return { ok: true, profile: this.publicProfile(this.refill(this.readNick(id)!)) };
      }
      if (!equalDigest(row.hash, hash)) return error('Nick ou chave inválida.');
      const expiresAt = Date.now() + 600_000;
      this.sql.exec('INSERT OR REPLACE INTO transfers VALUES (?, ?, ?)', id, generatedHash, expiresAt);
      return { ok: true, code: generated, expiresAt };
    });
  }
  private reserve(matchId: string, profiles: {nick:string;hash:string;shooter:string}[], wanted: number) {
    return this.transaction(() => {
      this.clean();
      if (this.readMatch(matchId)) return error('Esta partida já foi registrada.');
      if (Number(this.sql.exec<{n:number}>("SELECT COUNT(*) n FROM matches WHERE status = 'active'").one().n) >= 5) return error('Cinco partidas já estão acontecendo. Espere terminar uma.');
      const rows: NickRow[] = [];
      for (const p of profiles) {
        const row = this.owned(p.nick, p.hash);
        if (!row) return error('Nick ou chave inválida.');
        if (rows.some(r => r.id === row.id) || this.isBusy(row.id)) return error('Esse nick já está em uma partida.');
        if (!Object.hasOwn(cards, p.shooter) || cards[p.shooter] > row.wins) return error('Jogadeira ainda não liberada.');
        rows.push(row);
      }
      const friendly = rows.some(r => r.marbles === 0);
      const max = rows.length === 2 ? 7 : rows.length === 3 ? 5 : 3;
      const stake = friendly ? 1 : Math.min(wanted, max, ...rows.map(r => r.marbles));
      const expiresAt = Date.now() + LEASE;
      this.sql.exec("INSERT INTO matches VALUES (?, ?, ?, ?, ?, 'active', NULL)", matchId, JSON.stringify(rows.map(r => r.id)), stake, Number(friendly), expiresAt);
      for (const row of rows) this.sql.exec('INSERT INTO leases VALUES (?, ?)', row.id, matchId);
      return { ok: true, matchId, stake, friendly, profiles: rows.map(r => this.publicProfile(r)), expiresAt };
    });
  }
  private settle(id: string, gains: {nick:string;delta:number;win:boolean|number}[]) {
    return this.transaction(() => {
      this.clean();
      const match = this.readMatch(id);
      if (!match) return error('Partida desconhecida.');
      if (match.status === 'settled') return { ok: true, profiles: JSON.parse(match.result!), duplicate: true };
      if (match.status !== 'active') return error('Partida expirada ou encerrada.');
      const members: string[] = JSON.parse(match.profiles);
      if (gains.length !== members.length || new Set(gains.map(g => idOf(g.nick))).size !== members.length || gains.some(g => !members.includes(idOf(g.nick)))) return error('Jogadores não conferem.');
      if (gains.some(g => !Number.isSafeInteger(g.delta) || g.delta < -match.stake || g.delta > (members.length - 1) * match.stake || ![true, false, 0, 1].includes(g.win)) || gains.reduce((n,g) => n + g.delta, 0) !== 0 || gains.filter(g => !!g.win).length > 1) return error('Acerto de contas inválido.');
      const rows = members.map(member => this.readNick(member)!);
      if (!match.friendly) {
        for (const row of rows) {
          const gain = gains.find(g => idOf(g.nick) === row.id)!;
          if (row.marbles + gain.delta < 0 || !Number.isSafeInteger(row.marbles + gain.delta) || !Number.isSafeInteger(row.wins + Number(gain.win))) return error('Saldo inválido.');
        }
        for (const row of rows) {
          const gain = gains.find(g => idOf(g.nick) === row.id)!; const left = row.marbles + gain.delta;
          this.sql.exec('UPDATE profiles SET marbles = ?, wins = wins + ?, empty = ? WHERE id = ?', left, Number(gain.win), left ? null : day(), row.id);
        }
      }
      const profiles = members.map(member => this.publicProfile(this.readNick(member)!));
      this.sql.exec('DELETE FROM leases WHERE match_id = ?', id);
      this.sql.exec("UPDATE matches SET status = 'settled', result = ? WHERE id = ?", JSON.stringify(profiles), id);
      return { ok: true, profiles };
    });
  }
  private release(id: string) {
    this.sql.exec('DELETE FROM leases WHERE match_id = ?', id);
    this.sql.exec("UPDATE matches SET status = 'released' WHERE id = ? AND status = 'active'", id);
    return { ok: true };
  }
  private admin(authorized: boolean, body: Record<string, unknown>, client: string, fresh: { code: string; hash: string }) {
    return this.transaction(() => {
      this.clean();
      // Só chave errada conta, e por aparelho: o dono pode tocar em +1 à vontade e ninguém de fora o tranca.
      const tries = this.sql.exec<{count:number}>('SELECT count FROM rate_limits WHERE id = ? AND until > ?', 'admin:' + client, Date.now()).toArray()[0]?.count ?? 0;
      if (tries >= 10) return error('Muitas tentativas. Espere dez minutos.');
      if (!authorized) { this.throttle('admin:' + client, 10, 600_000); return error('Acesso do dono fechado ou chave incorreta.'); }
      const action = body.action, nick = nickOf(body.nick), id = idOf(nick);
      if (action === 'adjust' || action === 'add') {
        const delta = body.delta;
        const row = nick ? this.readNick(id) : undefined;
        if (!row || !Number.isSafeInteger(delta) || Math.abs(delta as number) > 999) return error('Nick ou quantidade inválida.');
        if (this.isBusy(id)) return error('Esse nick está em partida. Espere terminar.');
        const old = this.refill(row);
        const left = Math.max(0, old.marbles + (delta as number));
        if (!Number.isSafeInteger(left)) return error('Quantidade inválida.');
        this.sql.exec('UPDATE profiles SET marbles = ?, empty = ? WHERE id = ?', left, left ? null : day(), id);
      } else if (action === 'all+5' || action === 'all') {
        // Adding to active balances is safe; reservation still controls net loss.
        for (const row of this.sql.exec<NickRow>('SELECT * FROM profiles').toArray()) {
          const old = this.refill(row);
          if (Number.isSafeInteger(old.marbles + 5)) this.sql.exec('UPDATE profiles SET marbles = ?, empty = NULL WHERE id = ?', old.marbles + 5, old.id);
        }
      } else if (action === 'unlock' || action === 'release') {
        if (!nick || !this.readNick(id)) return error('Nick inválido.');
        const lease = this.sql.exec<{match_id:string}>('SELECT match_id FROM leases WHERE nick = ?', id).toArray()[0];
        // Unlock the entire abandoned match; otherwise it could still settle over a newer match.
        if (lease) this.release(lease.match_id);
      } else if (action === 'code') {
        // Trocou de celular ou o navegador esqueceu a chave (o iPhone apaga depois de uma semana sem abrir): o dono devolve o nick.
        if (!nick || !this.readNick(id)) return error('Nick inválido.');
        this.sql.exec('INSERT OR REPLACE INTO transfers VALUES (?, ?, ?)', id, fresh.hash, Date.now() + 600_000);
        return { ok: true, code: fresh.code };
      } else if (action !== 'list') return error('Comando inválido.');
      return { ok: true, profiles: this.sql.exec<NickRow>('SELECT * FROM profiles ORDER BY id').toArray().map(r => this.publicProfile(this.refill(r))) };
    });
  }
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return Response.json(error('Comando inválido.'), {status:405});
    let b: Record<string, unknown>;
    try { const text = await request.text(); if (text.length > 20_000) throw Error(); b = JSON.parse(text); if (!b || typeof b !== 'object' || Array.isArray(b)) throw Error(); }
    catch { return Response.json(error('Comando inválido.'), {status:400}); }
    const route = new URL(request.url).pathname;
    try {
      let result: object;
      if (route === '/claim' || route === '/profile' || route === '/transfer') {
        const nick = nickOf(b.nick);
        if (!nick || !keyOk(b.key)) return Response.json(error('Escolha um nick de até 12 letras e uma chave válida.'), {status:400});
        const hash = await digest(b.key);
        if (route === '/transfer') {
          const entered = b.code === undefined ? undefined : typeof b.code === 'string' ? b.code.trim().toUpperCase() : '';
          const generated = code();
          result = this.transfer(nick, hash, entered, entered !== undefined && entered.length === 8 ? await digest(entered) : undefined, generated, await digest(generated));
        } else result = this.claim(nick, hash, route === '/claim', clientOk(b.clientId) ? b.clientId : undefined);
      } else if (route === '/reserve') {
        if (!matchOk(b.matchId) || !Number.isSafeInteger(b.stake) || (b.stake as number) < 1 || (b.stake as number) > 7 || !Array.isArray(b.profiles) || b.profiles.length < 2 || b.profiles.length > 5) return Response.json(error('Partida inválida.'),{status:400});
        const profiles: {nick:string;hash:string;shooter:string}[] = [];
        for (const p of b.profiles) {
          const nick = nickOf(p?.nick);
          if (!nick || !(keyOk(p?.key) || typeof p?.keyHash === 'string' && /^[0-9a-f]{64}$/.test(p.keyHash)) || typeof p?.shooter !== 'string') return Response.json(error('Jogador inválido.'),{status:400});
          profiles.push({nick,hash:keyOk(p.key) ? await digest(p.key) : p.keyHash,shooter:p.shooter});
        }
        result = this.reserve(b.matchId, profiles, b.stake as number);
      } else if (route === '/settle') {
        if (!matchOk(b.matchId) || !Array.isArray(b.gains) || b.gains.length > 5 || b.gains.some(g => !g || !nickOf(g.nick))) return Response.json(error('Acerto de contas inválido.'), {status:400});
        result = this.settle(b.matchId, b.gains.map(g => ({ nick: nickOf(g.nick), delta: g.delta, win: g.win })));
      } else if (route === '/release') {
        if (!matchOk(b.matchId)) return Response.json(error('Partida inválida.'), {status:400});
        result = this.transaction(() => this.release(b.matchId as string));
      } else if (route === '/room-permit' || route === '/room-attempt') {
        const clientId = b.clientId;
        if (!clientOk(clientId)) return Response.json(error('Cliente inválido.'), {status:400});
        result = this.transaction(() => {
          this.clean();
          const creating = route === '/room-permit';
          if (!this.throttle(route + ':' + clientId, creating ? 10 : 60, creating ? 3_600_000 : 60_000))
            return error(creating ? 'Limite de salas criadas por hora. Tente mais tarde.' : 'Muitas tentativas de entrar. Espere um minuto.');
          if (creating && !this.throttle('rooms', DAILY.rooms, 24 * HOUR)) { anota('teto-diario', { de: 'salas' }); return error('Muitas salas criadas hoje. Tente amanhã.'); }
          return { ok: true };
        });
      } else if (route === '/admin') {
        const presented = typeof b.key === 'string' && b.key.length <= 1024 ? b.key : '';
        const configured = this.env.DONO;
        const equal = equalDigest(await digest(presented), await digest(configured || '')), fresh = code();
        result = this.admin(Boolean(configured && configured.length >= 12 && equal), b, typeof b.clientId === 'string' ? b.clientId : 'local', { code: fresh, hash: await digest(fresh) });
      } else return Response.json(error('Comando inválido.'), {status:404});
      return Response.json(result);
    } catch (e) {
      // No chat, nick, or credential data in logs, including thrown SQL errors.
      anota('erro-portaria', { rota: route, tipo: tipo(e) });
      return Response.json(error('Não deu para completar. Tente de novo.'), {status:500});
    }
  }
}
