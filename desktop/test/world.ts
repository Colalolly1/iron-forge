// A phone and a PC, with the real code of both and a network that can be made to fail.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Host } from '../../src/sync/host';
import { Line, Link, linkTo, Post, syncRound, Unreachable } from '../../src/sync/client';
import { phoneDevice } from '../../src/sync/device';
import * as phone from '../../src/utils/storage';
import type { Workout } from '../../src/types';
import { Store } from '../src/main/store';
import { memory } from './async-storage';

export { phone, memory };
export const vault = { lock: (s: string) => `x${s}`, unlock: (s: string) => s.slice(1) };
export const newDir = () => mkdtempSync(path.join(tmpdir(), 'iron-forge-pc-'));

export const workout = (id: string, day: number, kg = 60, extra: Partial<Workout> = {}): Workout => ({
  id, name: `Session ${id}`, startTime: new Date(Date.UTC(2026, 0, 1 + day, 18)).toISOString(), totalVolume: kg * 8, totalSets: 1, duration: 45,
  exercises: [{
    id: `${id}-1`, exerciseId: 'bb-bench-press', order: 0,
    exercise: { id: 'bb-bench-press', name: 'Barbell Bench Press', primaryMuscle: 'chest', secondaryMuscles: ['triceps'], category: 'barbell', force: 'push' },
    sets: [{ id: `${id}-s`, setNumber: 1, weight: kg, reps: 8, completed: true, notes: undefined }],
  }],
  ...extra,
});

export class World {
  link: Link | null = null;
  /** Chance that a question never arrives, and that an answer is lost on its way back. */
  lost = { ask: 0, answer: 0 };
  /** Called between messages, to change things while a sync is running. */
  between: (() => Promise<void>) | null = null;
  sent: string[] = [];
  random = Math.random;

  constructor(public pc: Store, public host: Host) {}

  static async make(dir = newDir()): Promise<World> {
    memory.clear();
    const pc = await Store.open(dir, vault);
    return new World(pc, new Host(pc));
  }

  async restartPc(): Promise<void> {
    this.pc = await Store.open(this.pc.dir, vault);
    this.host = new Host(this.pc);
  }

  post: Post = async (what, body) => {
    const wire = JSON.stringify(body);
    this.sent.push(wire);
    if (this.random() < this.lost.ask) throw new Unreachable('lost');
    const r = what === 'link' ? await this.host.link(JSON.parse(wire)) : await this.host.talk(JSON.parse(wire));
    if (this.between) await this.between();
    if (this.random() < this.lost.answer) throw new Unreachable('lost');
    return JSON.parse(JSON.stringify(r));
  };

  async linkUp(): Promise<void> {
    const { code } = this.host.openLinking();
    this.link = await linkTo(this.post, { ...this.host.hello(), address: 'here' }, code, 'Test phone');
    memory.set(phone.SYNC_KEYS.LINK, JSON.stringify(this.link));
  }

  sync = (missing?: 'delete' | 'restore') => syncRound(new Line(this.link!, this.post), phoneDevice, missing);

  /** What both hold, to compare. */
  async both() {
    return { phone: await phoneDevice.prints(), pc: { ...this.pc.prints() } };
  }
}
