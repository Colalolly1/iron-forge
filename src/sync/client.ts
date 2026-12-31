// The phone's side: links to a PC, and runs one round of syncing. Storage and
// the network are handed in, so it can be tested without either.

import type { Ask, LinkBody, Listing, PutItem, TalkBody } from './host';
import { kindOf, planSync, Prints, RecordKey, tooManyGone } from './records';
import { beginLink, finishLink, open, randomId, sameProof, seal, Sealed } from './secure';

export interface Link {
  /** This phone's own id, made when it was linked. */
  phone: string;
  key: string;
  pcId: string;
  pcName: string;
  /** Where the PC last answered, e.g. 192.168.1.20. */
  address: string;
  linkedAt: number;
}

/** Sends a body to the PC and gives back its answer. Throws Unreachable when there is none. */
export type Post = (what: 'link' | 'talk', body: LinkBody | TalkBody) => Promise<{ status: number; body: any }>;

/** The PC can't be reached now. Nothing is wrong: it waits for the next time. */
export class Unreachable extends Error {}
/** The PC no longer knows this phone. */
export class Unlinked extends Error {}
export class WrongCode extends Error {}

export async function linkTo(
  post: Post, pc: { id: string; address: string; name: string }, code: string, phoneName: string, now = Date.now(),
): Promise<Link> {
  const phone = randomId();
  const attempt = randomId();
  const mine = beginLink(code, attempt, phone, pc.id);
  const first = await post('link', { step: 'share', attempt, phone, share: mine.share });
  if (first.status === 409) throw new Error('In Smick on your PC, open Settings, choose Show the code, then type it here.');
  if (first.status !== 200) throw new Error("Your PC didn't accept that. Try again.");
  let keys;
  try {
    keys = finishLink(mine, first.body.share, attempt, mine.share, first.body.share);
  } catch {
    throw new Error("Your PC's answer made no sense. Try again.");
  }
  // The PC proves it knows the code before the phone shows that it does.
  if (!sameProof(keys.pcProof, first.body.proof)) throw new WrongCode("That isn't the code on your PC. Check it and try again.");
  const second = await post('link', { step: 'prove', attempt, proof: keys.phoneProof, name: phoneName });
  if (second.status !== 200) throw new Error("Linking didn't finish. Try again.");
  open(keys.key, second.body as Sealed, `linked ${attempt}`);
  return { phone, key: keys.key, pcId: pc.id, pcName: pc.name, address: pc.address, linkedAt: now };
}

/** Asks sealed questions and opens the answers. */
export class Line {
  private talk = '';
  private seq = 0;
  constructor(private link: Link, private post: Post) {}

  async open(): Promise<{ version: number; epoch: string }> {
    const r = await this.send<{ talk: string; version: number; epoch: string }>({ do: 'open' });
    this.talk = r.talk;
    this.seq = 0;
    return r;
  }

  async ask<T>(ask: Ask): Promise<T> {
    if (!this.talk) await this.open();
    const r = await this.send<T & { again?: boolean; error?: string }>(ask);
    // The PC was restarted in between: begin again. Every question can safely be asked twice.
    if (r.again) {
      await this.open();
      const second = await this.send<T & { again?: boolean; error?: string }>(ask);
      if (second.again) throw new Error('Your PC and phone lost their place. It will try again.');
      if (second.error) throw new Error(second.error);
      return second;
    }
    if (r.error) throw new Error(r.error);
    return r;
  }

  private async send<T>(ask: Ask): Promise<T> {
    this.seq += 1;
    const sealed = seal(this.link.key, { talk: this.talk || undefined, seq: this.seq, ask }, `to pc ${this.link.phone}`);
    const r = await this.post('talk', { ...sealed, phone: this.link.phone });
    if (r.status === 401) throw new Unlinked('Your PC no longer knows this phone. Link them again.');
    if (r.status !== 200) throw new Error(`Your PC answered with an error (${r.status}).`);
    return open<T>(this.link.key, r.body as Sealed, `to phone ${sealed.n}`);
  }
}

/** What is saved on the phone. */
export interface Device {
  /**
   * The PC's data has a new epoch when it was put back from a backup. What was
   * agreed before no longer says what was deleted, so it is forgotten, and both
   * sides end up with everything either has.
   */
  begin(epoch: string): Promise<void>;
  prints(): Promise<Prints>;
  changedAt(): Promise<Record<RecordKey, number>>;
  agreed(): Promise<Prints>;
  values(keys: RecordKey[]): Promise<Map<RecordKey, unknown>>;
  /**
   * Puts the PC's version of some records in place and remembers that both
   * sides agree, in one save. A record that isn't what `expect` says any more
   * was changed meanwhile: it is left alone. Gives back the ones it took.
   */
  take(items: { key: RecordKey; value: unknown; expect: string | null }[]): Promise<RecordKey[]>;
  /** Remembers what both sides hold. Null: neither has it. */
  agree(prints: Record<RecordKey, string | null>): Promise<void>;
}

export interface Held { where: 'phone' | 'pc'; workouts: number }
export interface Round {
  received: number;
  sent: number;
  /** Workouts missing on one side that weren't deleted on the other, because there were so many. */
  held: Held | null;
  /** The PC's version that the phone is now in step with; -1 when it should look again. */
  version: number;
}

const chunks = <T,>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
/** A workout is a few KB, so this keeps each message, and each save, small. */
const BATCH = 40;

/**
 * One round: compare, fetch, send. Safe to stop anywhere: what was agreed is
 * only written down once both sides have it, so the next round picks it up.
 *
 * `missing`: what to do about a great many missing workouts, once asked.
 */
export async function syncRound(line: Line, device: Device, missing?: 'delete' | 'restore'): Promise<Round> {
  await device.begin((await line.open()).epoch);
  const there = await line.ask<Listing>({ do: 'list' });
  const here = await device.prints();
  const plan = planSync(here, there.prints, await device.agreed(), await device.changedAt(), there.changedAt);
  let held: Held | null = null;
  const lostHere = tooManyGone(plan.dropThere, there.prints);
  const lostThere = tooManyGone(plan.dropHere, here);
  if ((lostHere || lostThere) && missing !== 'delete') {
    if (missing === 'restore') {
      if (lostHere) plan.pull.push(...plan.dropThere);
      if (lostThere) plan.push.push(...plan.dropHere);
    } else {
      held = lostHere ? { where: 'phone', workouts: lostHere } : { where: 'pc', workouts: lostThere };
    }
    if (lostHere) plan.dropThere = [];
    if (lostThere) plan.dropHere = [];
  }

  if (plan.same.length + plan.gone.length > 0) {
    await device.agree(Object.fromEntries([...plan.same.map(k => [k, here[k]]), ...plan.gone.map(k => [k, null])]));
  }

  let received = 0;
  let sent = 0;
  let version = there.version;
  /** The PC's own data moved on during this round, so there is more to fetch. */
  let moved = false;

  if (plan.beaten.length > 0) {
    const mine = await device.values(plan.beaten);
    await line.ask({ do: 'keep', records: Object.fromEntries(mine) });
  }
  const taking: Parameters<Device['take']>[0] = plan.dropHere.map(key => ({ key, value: null, expect: here[key] }));
  for (const keys of chunks(plan.pull, BATCH)) {
    const { records } = await line.ask<{ records: Record<RecordKey, unknown> }>({ do: 'get', keys });
    taking.push(...keys.filter(k => records[k] !== undefined).map(k => ({ key: k, value: records[k], expect: here[k] ?? null })));
  }
  if (taking.length > 0) received = (await device.take(taking)).length;

  // Settings go first: a PC that has none yet needs the unit before the weights.
  const order = [...plan.push].sort((a, b) => Number(kindOf(b) === 'setting') - Number(kindOf(a) === 'setting'));
  const put = async (items: PutItem[]) => {
    const r = await line.ask<{ saved: Record<RecordKey, string | null>; before: number; version: number }>({ do: 'put', items });
    await device.agree(r.saved);
    sent += Object.keys(r.saved).length;
    if (r.before !== version) moved = true;
    version = r.version;
  };
  for (const keys of chunks(order, BATCH)) {
    const values = await device.values(keys);
    await put(keys.filter(k => values.has(k)).map(key => ({ key, value: values.get(key), expect: there.prints[key] ?? null })));
  }
  if (plan.dropThere.length > 0) await put(plan.dropThere.map(key => ({ key, value: null, expect: there.prints[key] })));

  const end = await line.ask<{ version: number }>({ do: 'done' });
  return { received, sent, held, version: moved || end.version !== version ? -1 : version };
}
