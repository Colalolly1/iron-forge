// The PC's copy of everything: one file, written whole and safely each time,
// with a copy kept for each day and every replaced version put aside.

import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { fingerprint, kindOf, Part, partOf, PARTS, Prints, RecordKey, recordsIn, Saved, withRecords } from '../../../src/sync/records';
import type { HostStore, LinkedPhone } from '../../../src/sync/host';

export const DATA_FILE = 'iron-forge.json';
const DEVICE_FILE = 'device.json';
const REPLACED_FILE = 'replaced.jsonl';
const DAYS_KEPT = 30;
const REPLACED_LIMIT = 8 * 1024 * 1024;

export interface DataFile extends Saved {
  PC: { epoch: string; version: number; changedAt: Record<RecordKey, number> };
}

export interface Settings {
  theme: 'system' | 'dark' | 'light';
  background: boolean;
}

interface DeviceFile {
  pcId: string;
  phones: LinkedPhone[];
  settings: Settings;
}

/** Hides the phones' keys in the file; Windows ties them to the person signed in. */
export interface Vault { lock(plain: string): string; unlock(locked: string): string }

/** Written beside, flushed to the disk, then swapped in: a power cut leaves the old file or the new one, never half. */
async function writeSafely(file: string, text: string): Promise<void> {
  const beside = `${file}.new`;
  const h = await fs.open(beside, 'w');
  try {
    await h.writeFile(text, 'utf8');
    await h.sync();
  } finally {
    await h.close();
  }
  for (let i = 0; ; i++) {
    try {
      await fs.rename(beside, file);
      return;
    } catch (e: any) {
      // Windows refuses for a moment while a virus scanner or a backup has the file open.
      if (i >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(e?.code)) throw e;
      await new Promise(r => setTimeout(r, 40 * 2 ** i));
    }
  }
}

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function readable(text: string): DataFile | null {
  try {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    if (d.WORKOUTS !== undefined && !Array.isArray(d.WORKOUTS)) return null;
    return d;
  } catch {
    return null;
  }
}

export class Store implements HostStore {
  readonly pcName = hostname() || 'My PC';
  private saved: Saved = {};
  private meta: DataFile['PC'] = { epoch: randomUUID(), version: 0, changedAt: {} };
  private device: DeviceFile = { pcId: randomUUID().replace(/-/g, ''), phones: [], settings: { theme: 'system', background: true } };
  private held: Prints = {};
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<(from: string) => void>();
  /** Said once, when the data had to be put back from a daily copy. */
  notice: string | null = null;

  private constructor(readonly dir: string, private vault: Vault) {}

  static async open(dir: string, vault: Vault): Promise<Store> {
    const s = new Store(dir, vault);
    await fs.mkdir(path.join(dir, 'backups'), { recursive: true });
    await s.load();
    return s;
  }

  get pcId() { return this.device.pcId; }
  get data(): Saved { return this.saved; }
  get settings(): Settings { return this.device.settings; }
  prints = () => this.held;
  changedAt = () => this.meta.changedAt;
  version = () => this.meta.version;
  epoch = () => this.meta.epoch;
  phones = () => this.device.phones;

  onChange(fn: (from: string) => void): void { this.listeners.add(fn); }

  private file = (name: string) => path.join(this.dir, name);

  private async load(): Promise<void> {
    const raw = existsSync(this.file(DATA_FILE)) ? await fs.readFile(this.file(DATA_FILE), 'utf8') : null;
    if (raw !== null) {
      const d = readable(raw);
      if (d?.PC) {
        this.adopt(d);
        this.meta = d.PC;
      } else {
        // Kept, not written over: there may be something to rescue in it.
        await fs.rename(this.file(DATA_FILE), this.file(`unreadable-${Date.now()}.json`));
        await this.loadNewestCopy();
      }
    }
    const dev = existsSync(this.file(DEVICE_FILE)) ? await fs.readFile(this.file(DEVICE_FILE), 'utf8') : null;
    try {
      const d = dev && (JSON.parse(dev) as DeviceFile);
      if (d) {
        this.device = { ...this.device, ...d, settings: { ...this.device.settings, ...d.settings } };
        this.device.phones = d.phones.flatMap(p => {
          try { return [{ ...p, key: this.vault.unlock(p.key) }]; } catch { return []; }
        });
      }
    } catch {
      // The phone will ask to be linked again; no workouts are in this file.
    }
    if (!dev) await this.saveDevice();
  }

  private async loadNewestCopy(): Promise<void> {
    for (const name of (await this.backups()).reverse()) {
      const d = readable(await fs.readFile(path.join(this.dir, 'backups', name), 'utf8'));
      if (!d) continue;
      this.adopt(d);
      this.notice = `Iron Forge couldn't read its data file, so it went back to the copy from ${name.slice(11, 21)}. Anything newer comes back from your phone when it next syncs.`;
      // An older copy: what is missing from it was not deleted.
      this.meta = { epoch: randomUUID(), version: (d.PC?.version ?? 0) + 1000, changedAt: {} };
      await this.write();
      return;
    }
    this.notice = "Iron Forge couldn't read its data file and had no copy to go back to. It will fill up again when your phone next syncs.";
  }

  private adopt(d: Saved): void {
    this.saved = Object.fromEntries(PARTS.filter(p => d[p] !== undefined && d[p] !== null).map(p => [p, d[p]])) as Saved;
    this.held = {};
    for (const p of PARTS) for (const [k, v] of recordsIn(p, this.saved[p])) this.held[k] = fingerprint(v);
  }

  async backups(): Promise<string[]> {
    return (await fs.readdir(path.join(this.dir, 'backups'))).filter(n => /^iron-forge-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
  }

  /** The file as it was before today's first change becomes that day's copy. */
  private async keepDailyCopy(): Promise<void> {
    if (!existsSync(this.file(DATA_FILE))) return;
    const copy = path.join(this.dir, 'backups', `iron-forge-${day()}.json`);
    if (!existsSync(copy)) await fs.copyFile(this.file(DATA_FILE), copy);
    const all = await this.backups();
    for (const old of all.slice(0, Math.max(0, all.length - DAYS_KEPT))) await fs.rm(path.join(this.dir, 'backups', old));
  }

  private async write(): Promise<void> {
    await this.keepDailyCopy();
    const d: DataFile = { ...this.saved, PC: this.meta };
    await writeSafely(this.file(DATA_FILE), JSON.stringify(d));
  }

  private saveDevice(): Promise<void> {
    const d: DeviceFile = { ...this.device, phones: this.device.phones.map(p => ({ ...p, key: this.vault.lock(p.key) })) };
    return writeSafely(this.file(DEVICE_FILE), JSON.stringify(d, null, 2));
  }

  /** One change at a time, in order. */
  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }

  get(key: RecordKey): unknown {
    const part = partOf(key);
    return part ? recordsIn(part, this.saved[part]).get(key) : undefined;
  }

  put(changes: Map<RecordKey, unknown>, from: string): Promise<void> {
    return this.inTurn(async () => {
      const was = { saved: this.saved, meta: this.meta, held: this.held };
      const next: Saved = { ...this.saved };
      const held = { ...this.held };
      const changedAt = { ...this.meta.changedAt };
      const replaced: Record<RecordKey, unknown> = {};
      let changed = false;
      for (const part of PARTS) {
        const mine = new Map([...changes].filter(([k, v]) => partOf(k) === part && (v === null ? held[k] !== undefined : fingerprint(v) !== held[k])));
        if (mine.size === 0) continue;
        const before = recordsIn(part, this.saved[part]);
        for (const [k, v] of mine) {
          if (before.has(k) && kindOf(k) !== 'setting') replaced[k] = before.get(k);
          if (v === null) delete held[k];
          else held[k] = fingerprint(v);
          if (from === 'pc') changedAt[k] = Date.now();
          else delete changedAt[k];
        }
        (next as Record<Part, unknown>)[part] = withRecords(part, this.saved[part], mine);
        changed = true;
      }
      if (!changed) return;
      if (Object.keys(replaced).length > 0) await this.keep(replaced, from === 'pc' ? 'changed on this PC' : `changed on ${from}`);
      this.saved = next;
      this.held = held;
      this.meta = { ...this.meta, version: this.meta.version + 1, changedAt };
      try {
        await this.write();
      } catch (e) {
        // Not on the disk, so it didn't happen: the phone keeps its copy and tries again.
        Object.assign(this, was);
        throw e;
      }
      this.listeners.forEach(fn => fn(from));
    });
  }

  async keep(records: Record<RecordKey, unknown>, why: string): Promise<void> {
    const file = this.file(REPLACED_FILE);
    const at = new Date().toISOString();
    await fs.appendFile(file, Object.entries(records).map(([key, was]) => `${JSON.stringify({ at, why, key, was })}\n`).join(''));
    if ((await fs.stat(file)).size > REPLACED_LIMIT) await fs.rename(file, this.file('replaced-older.jsonl'));
  }

  savePhone(p: LinkedPhone): Promise<void> {
    return this.inTurn(async () => {
      const known = this.device.phones.some(x => x.id === p.id);
      this.device.phones = known ? this.device.phones.map(x => (x.id === p.id ? p : x)) : [...this.device.phones, p];
      await this.saveDevice();
    });
  }

  forgetPhone(id: string): Promise<void> {
    return this.inTurn(async () => {
      this.device.phones = this.device.phones.filter(p => p.id !== id);
      await this.saveDevice();
    });
  }

  saveSettings(s: Partial<Settings>): Promise<void> {
    return this.inTurn(async () => {
      this.device.settings = { ...this.device.settings, ...s };
      await this.saveDevice();
    });
  }

  /**
   * Brings in a backup file from the phone. Whatever the file has is put in;
   * nothing the PC has beyond that is taken out.
   */
  async importBackup(text: string): Promise<{ workouts: number }> {
    const d = readable(text);
    if (!d || !PARTS.some(p => d[p] !== undefined)) throw new Error("That isn't an Iron Forge backup file.");
    const changes = new Map<RecordKey, unknown>();
    for (const p of PARTS) for (const [k, v] of recordsIn(p, d[p])) changes.set(k, v);
    const before = Object.keys(this.held).filter(k => kindOf(k) === 'workout').length;
    // Old versions may come back with it, so earlier agreements with the phone no longer hold.
    this.meta = { ...this.meta, epoch: randomUUID() };
    await this.put(changes, 'pc');
    return { workouts: Object.keys(this.held).filter(k => kindOf(k) === 'workout').length - before };
  }

  /** Everything, in the same form as the phone's own backup, so either app can read it. */
  backupText = () => JSON.stringify(this.saved, null, 2);
}
