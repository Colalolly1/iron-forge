// Thousands of random changes on both sides, over a network that keeps
// failing. Whatever happens, both must end up the same and nothing may vanish.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { phone, workout, World } from './world';

const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

for (let part = 0; part < 4; part++) {
  test(`random changes over a failing network, part ${part + 1}`, async () => {
    for (let run = 0; run < 12; run++) {
      const r = dice(1000 * part + run + 1);
      const w = await World.make();
      w.random = r;
      for (let i = 0; i < 25; i++) await phone.saveWorkout(workout(`s${i}`, i));
      await w.linkUp();
      const deleted = new Set<string>();
      const edits = new Map<string, number>();
      const all = new Set(Array.from({ length: 25 }, (_, i) => `s${i}`));
      let n = 0;
      const pick = (xs: string[]) => xs[Math.floor(r() * xs.length)];
      const change = async () => {
        const onPhone = r() < 0.5;
        const have = onPhone ? (await phone.getWorkouts()).map(x => x.id) : (w.pc.data.WORKOUTS ?? []).map(x => x.id);
        const what = r();
        n++;
        if (what < 0.45 || have.length < 10) {
          const x = workout(`n${n}`, n, 50 + n);
          all.add(x.id);
          edits.set(x.id, 50 + n);
          if (onPhone) await phone.saveWorkout(x); else await w.pc.put(new Map([[`workout/${x.id}`, x]]), 'pc');
        } else if (what < 0.85) {
          const id = pick(have);
          const x = workout(id, n, 1000 + n);
          edits.set(id, 1000 + n);
          if (onPhone) await phone.saveWorkout(x); else await w.pc.put(new Map([[`workout/${id}`, x]]), 'pc');
        } else {
          const id = pick(have);
          deleted.add(id);
          if (onPhone) await phone.deleteWorkout(id); else await w.pc.put(new Map([[`workout/${id}`, null]]), 'pc');
        }
      };
      for (let round = 0; round < 25; round++) {
        for (let i = Math.floor(r() * 4); i > 0; i--) await change();
        w.lost = { ask: r() * 0.2, answer: r() * 0.2 };
        const busy = r() < 0.3;
        w.between = busy ? async () => { if (r() < 0.4) await change(); } : null;
        if (r() < 0.05) await w.restartPc();
        await w.sync().catch(e => { if (!/lost/.test(e.message)) throw e; });
      }
      w.between = null;
      w.lost = { ask: 0, answer: 0 };
      await w.sync('delete'); await w.sync('delete');
      const b = await w.both();
      assert.deepEqual(b.phone, b.pc, `run ${part}/${run}: both the same`);
      const have = new Set((await phone.getWorkouts()).map(x => x.id));
      for (const id of all) if (!deleted.has(id)) assert.ok(have.has(id), `run ${part}/${run}: ${id} was never deleted, so it must be there`);
      const again = await w.sync();
      assert.deepEqual([again.sent, again.received], [0, 0]);
    }
  });
}
