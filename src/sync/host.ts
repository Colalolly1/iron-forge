// The PC's side: answers the phone. Storage and the network are handed in, so
// it can be tested without either.

import type { RecordKey, Prints } from './records';
import { fingerprint, partOf } from './records';
import { beginLink, finishLink, Handshake, LinkKeys, open, PROTOCOL, randomId, sameProof, seal, Sealed } from './secure';

export interface LinkedPhone {
  id: string;
  name: string;
  key: string;
  linkedAt: number;
  lastSync: number | null;
}

export interface HostStore {
  readonly pcId: string;
  readonly pcName: string;
  prints(): Prints;
  /** When each record was last changed on the PC itself. */
  changedAt(): Record<RecordKey, number>;
  /** Goes up with every change. */
  version(): number;
  /** Changes when the data was put back from a backup rather than carried on with. */
  epoch(): string;
  get(key: RecordKey): unknown;
  /** Saves all or none, and safely, before it returns. Null takes a record out. */
  put(changes: Map<RecordKey, unknown>, from: string): Promise<void>;
  /** Puts a version aside that lost to a later one. */
  keep(records: Record<RecordKey, unknown>, why: string): Promise<void>;
  phones(): LinkedPhone[];
  savePhone(p: LinkedPhone): Promise<void>;
}

// ─── Messages ───────────────────────────────────────────────────────────────

export type Ask =
  | { do: 'open' }
  | { do: 'list' }
  | { do: 'version' }
  | { do: 'get'; keys: RecordKey[] }
  | { do: 'put'; items: PutItem[] }
  | { do: 'keep'; records: Record<RecordKey, unknown> }
  | { do: 'done' }
  | { do: 'unlink' };

/** `expect` is what the PC held when it was asked; if that has changed since, the item waits for the next round. */
export interface PutItem { key: RecordKey; value: unknown; expect: string | null }

export interface Listing { prints: Prints; changedAt: Record<RecordKey, number>; version: number }

export interface TalkBody extends Sealed { phone: string }
export type LinkBody =
  | { step: 'share'; attempt: string; phone: string; share: string }
  | { step: 'prove'; attempt: string; proof: string; name: string };

export interface Reply { status: number; body: unknown }

const CODE_LIFE = 10 * 60 * 1000;
/** Wrong guesses before the code on the screen is replaced, and before linking shuts until it is opened again. */
const TRIES_PER_CODE = 5;
const TRIES_IN_ALL = 20;

const sixDigits = () => String(Number(BigInt(`0x${randomId(8)}`) % 1000000n)).padStart(6, '0');

export interface LinkCode { code: string; until: number }

export class Host {
  private code: (LinkCode & { tries: number }) | null = null;
  private triesLeft = 0;
  private attempts = new Map<string, { keys: LinkKeys; phone: string; at: number }>();
  /** For each phone, the talk now going on. Old messages can't be played back into it. */
  private talks = new Map<string, { id: string; seq: number }>();

  constructor(
    private store: HostStore,
    private events: { linked?: (p: LinkedPhone) => void; codeChanged?: (c: LinkCode | null) => void; unlinked?: (id: string) => void; synced?: (id: string) => void } = {},
    private now: () => number = Date.now,
  ) {}

  hello() {
    return { app: 'iron-forge', id: this.store.pcId, name: this.store.pcName, protocol: PROTOCOL };
  }

  /** Shows a code and starts listening for a phone that knows it. */
  openLinking(): LinkCode {
    this.triesLeft = TRIES_IN_ALL;
    return this.newCode();
  }

  closeLinking(): void {
    this.code = null;
    this.triesLeft = 0;
    this.attempts.clear();
    this.events.codeChanged?.(null);
  }

  currentCode(): LinkCode | null {
    if (this.code && this.code.until <= this.now() && this.triesLeft > 0) this.newCode();
    return this.code && { code: this.code.code, until: this.code.until };
  }

  private newCode(): LinkCode {
    this.code = { code: sixDigits(), until: this.now() + CODE_LIFE, tries: TRIES_PER_CODE };
    this.attempts.clear();
    const shown = { code: this.code.code, until: this.code.until };
    this.events.codeChanged?.(shown);
    return shown;
  }

  async link(b: LinkBody): Promise<Reply> {
    if (b?.step === 'share') {
      if (!this.currentCode() || !this.code) return { status: 409, body: { why: 'closed' } };
      if (![b.attempt, b.phone, b.share].every(x => typeof x === 'string' && /^[0-9a-f]{16,128}$/.test(x))) return { status: 400, body: { why: 'bad' } };
      // Every answer lets the asker check one guess, so each one is counted.
      if (this.triesLeft <= 0) { this.closeLinking(); return { status: 409, body: { why: 'closed' } }; }
      this.triesLeft -= 1;
      this.code.tries -= 1;
      const { code } = this.code;
      let share: string, keys: LinkKeys;
      try {
        const mine: Handshake = beginLink(code, b.attempt, b.phone, this.store.pcId);
        share = mine.share;
        keys = finishLink(mine, b.share, b.attempt, b.share, share);
      } catch {
        return { status: 400, body: { why: 'bad' } };
      }
      if (this.code.tries <= 0) this.newCode();
      this.attempts.set(b.attempt, { keys, phone: b.phone, at: this.now() });
      return { status: 200, body: { share, proof: keys.pcProof } };
    }
    if (b?.step === 'prove') {
      const a = this.attempts.get(b.attempt);
      this.attempts.delete(b.attempt);
      if (!a || this.now() - a.at > 60000 || !sameProof(a.keys.phoneProof, b.proof)) return { status: 403, body: { why: 'code' } };
      const phone: LinkedPhone = { id: a.phone, name: String(b.name || 'Phone').slice(0, 60), key: a.keys.key, linkedAt: this.now(), lastSync: null };
      await this.store.savePhone(phone);
      this.talks.delete(phone.id);
      this.closeLinking();
      this.events.linked?.(phone);
      return { status: 200, body: seal(phone.key, { ok: true, name: this.store.pcName }, `linked ${b.attempt}`) };
    }
    return { status: 400, body: { why: 'bad' } };
  }

  /** One sealed question, one sealed answer, tied to it. */
  async talk(b: TalkBody): Promise<Reply> {
    const phone = this.store.phones().find(p => p.id === b?.phone);
    if (!phone) return { status: 401, body: { why: 'unlinked' } };
    let ask: { talk?: string; seq?: number; ask: Ask };
    try {
      ask = open(phone.key, b, `to pc ${phone.id}`);
    } catch {
      return { status: 401, body: { why: 'sealed' } };
    }
    const reply = (body: unknown): Reply => ({ status: 200, body: seal(phone.key, body, `to phone ${b.n}`) });

    if (ask.ask.do === 'open') {
      const id = randomId();
      this.talks.set(phone.id, { id, seq: 0 });
      return reply({ talk: id, version: this.store.version(), epoch: this.store.epoch() });
    }
    const talk = this.talks.get(phone.id);
    if (!talk || ask.talk !== talk.id || typeof ask.seq !== 'number' || ask.seq <= talk.seq) return reply({ again: true });
    talk.seq = ask.seq;
    try {
      return reply(await this.answer(phone, ask.ask));
    } catch (e: any) {
      return reply({ error: e?.message || 'The PC could not save that.' });
    }
  }

  private async answer(phone: LinkedPhone, ask: Ask): Promise<unknown> {
    switch (ask.do) {
      case 'list': {
        const l: Listing = { prints: this.store.prints(), changedAt: this.store.changedAt(), version: this.store.version() };
        return l;
      }
      case 'version':
        return { version: this.store.version() };
      case 'get':
        return { records: Object.fromEntries(ask.keys.filter(k => this.store.get(k) !== undefined).map(k => [k, this.store.get(k)])) };
      case 'put': {
        const before = this.store.version();
        const held = this.store.prints();
        const take = ask.items.filter(i => partOf(i.key) && (held[i.key] ?? null) === i.expect);
        if (take.length > 0) await this.store.put(new Map(take.map(i => [i.key, i.value])), phone.name);
        return { saved: Object.fromEntries(take.map(i => [i.key, i.value === null ? null : fingerprint(i.value)])), before, version: this.store.version() };
      }
      case 'keep':
        await this.store.keep(ask.records, `from ${phone.name}, changed on both`);
        return { ok: true };
      case 'done':
        await this.store.savePhone({ ...phone, lastSync: this.now() });
        this.events.synced?.(phone.id);
        return { version: this.store.version() };
      case 'unlink':
        this.events.unlinked?.(phone.id);
        return { ok: true };
      default:
        return { error: 'This PC needs a newer Iron Forge.' };
    }
  }
}
