// The phone's storage, in memory. Every call takes a turn of the clock, as the real one does.
const held = new Map<string, string>();
const wait = () => new Promise<void>(r => setImmediate(r));
export const memory = held;
export default {
  async getItem(k: string) { await wait(); return held.get(k) ?? null; },
  async setItem(k: string, v: string) { await wait(); held.set(k, v); },
  async removeItem(k: string) { await wait(); held.delete(k); },
  async getMany(ks: string[]) { await wait(); return Object.fromEntries(ks.map(k => [k, held.get(k) ?? null])); },
  async setMany(e: Record<string, string>) { await wait(); for (const [k, v] of Object.entries(e)) held.set(k, v); },
};
