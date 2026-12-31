import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { Line, linkTo, syncRound, Unlinked, WrongCode } from '../../src/sync/client';
import { phoneDevice } from '../../src/sync/device';
import { Host } from '../../src/sync/host';
import { fingerprint } from '../../src/sync/records';
import { DEFAULT_PROFILE } from '../../src/utils/storage';
import { Store } from '../src/main/store';
import { memory, newDir, phone, workout, World } from './world';

const ids = (ws: { id: string }[] | undefined) => (ws ?? []).map(w => w.id).sort();
const agree = async (w: World) => { const b = await w.both(); assert.deepEqual(b.phone, b.pc); };

test('the first sync brings everything over, and a second has nothing to do', async () => {
  const w = await World.make();
  for (let i = 0; i < 130; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await phone.saveProfile({ ...DEFAULT_PROFILE, weightUnit: 'kg', name: 'Sam' });
  await phone.saveTemplate({ id: 't1', name: 'Push', exercises: [], muscleGroups: [], timesUsed: 0, createdAt: 'x' });
  await phone.setPlanOverride('2026-01-05', 'rest');
  await phone.saveExerciseNote('bb-bench-press', 'Elbows in');
  await phone.saveExerciseRestTimer('bb-bench-press', 150);
  await phone.saveMeasurement({ id: 'm1', date: '2026-01-01', weight: 80 });
  await w.linkUp();
  const r = await w.sync();
  assert.equal(ids(w.pc.data.WORKOUTS).length, 130);
  assert.equal(w.pc.data.PROFILE?.weightUnit, 'kg');
  assert.equal((w.pc.data.PROFILE as any).sound, undefined);
  assert.equal(w.pc.data.EXERCISE_NOTES?.['bb-bench-press'], 'Elbows in');
  assert.ok(r.sent > 130);
  await agree(w);
  assert.equal(w.pc.data.WORKOUTS![0].id, 'w129', 'newest first');
  const again = await w.sync();
  assert.deepEqual([again.sent, again.received, again.held], [0, 0, null]);
});

test('changes, additions and deletions go both ways', async () => {
  const w = await World.make();
  for (let i = 0; i < 20; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  await w.sync();
  await phone.saveWorkout(workout('w3', 3, 99));
  await phone.deleteWorkout('w4');
  await w.pc.put(new Map<string, unknown>([
    ['workout/w5', null], ['template/pc1', { id: 'pc1', name: 'Legs', exercises: [], muscleGroups: [], timesUsed: 0, createdAt: 'x' }],
    ['plan/2026-02-01', 'pc1'], ['measurement/m9', { id: 'm9', date: '2026-02-01', weight: 81 }],
  ]), 'pc');
  await w.sync();
  await agree(w);
  assert.equal(w.pc.data.WORKOUTS!.find(x => x.id === 'w3')!.exercises[0].sets[0].weight, 99);
  assert.ok(!ids(w.pc.data.WORKOUTS).includes('w4'));
  assert.ok(!ids(await phone.getWorkouts()).includes('w5'));
  assert.equal((await phone.getTemplates())[0].name, 'Legs');
  assert.equal((await phone.getPlanOverrides())['2026-02-01'], 'pc1');
  assert.equal((await phone.getPRs())[0].setWeight, 99, 'records are worked out again');
});

test('changed on both: the later one wins and the other is put aside', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('a', 1));
  await phone.saveWorkout(workout('b', 2));
  await w.linkUp();
  await w.sync();
  const nap = () => new Promise(r => setTimeout(r, 5));
  await phone.saveWorkout(workout('a', 1, 70)); await nap();
  await w.pc.put(new Map([['workout/a', workout('a', 1, 80)], ['workout/b', workout('b', 2, 80)]]), 'pc'); await nap();
  await phone.saveWorkout(workout('b', 2, 90));
  await w.sync();
  await agree(w);
  const kg = async (id: string) => (await phone.getWorkouts()).find(x => x.id === id)!.exercises[0].sets[0].weight;
  assert.equal(await kg('a'), 80);
  assert.equal(await kg('b'), 90);
  const aside = readFileSync(path.join(w.pc.dir, 'replaced.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.ok(aside.some(x => x.key === 'workout/a' && x.was.exercises[0].sets[0].weight === 70));
  assert.ok(aside.some(x => x.key === 'workout/b' && x.was.exercises[0].sets[0].weight === 80));
});

test('deleted on one and changed on the other: the workout is kept', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('a', 1));
  await phone.saveWorkout(workout('b', 2));
  await w.linkUp();
  await w.sync();
  await phone.deleteWorkout('a');
  await w.pc.put(new Map<string, unknown>([['workout/a', workout('a', 1, 80)], ['workout/b', null]]), 'pc');
  await phone.saveWorkout(workout('b', 2, 90));
  await w.sync();
  await agree(w);
  assert.deepEqual(ids(await phone.getWorkouts()), ['a', 'b']);
});

test('a great many missing workouts are asked about, never just deleted', async () => {
  for (const answer of ['restore', 'delete'] as const) {
    const w = await World.make();
    for (let i = 0; i < 30; i++) await phone.saveWorkout(workout(`w${i}`, i));
    await w.linkUp();
    await w.sync();
    memory.set('@ironforge/workouts', JSON.stringify([workout('w0', 0), workout('new', 40)]));
    const r = await w.sync();
    assert.deepEqual(r.held, { where: 'phone', workouts: 29 });
    assert.equal(ids(w.pc.data.WORKOUTS).length, 31, 'the new one arrives, none go');
    assert.deepEqual((await w.sync()).held, { where: 'phone', workouts: 29 }, 'still waiting for an answer');
    await w.sync(answer);
    await agree(w);
    assert.equal(ids(await phone.getWorkouts()).length, answer === 'restore' ? 31 : 2);
  }
});

test('clearing the phone leaves the PC as it is, and linking again fills the phone', async () => {
  const w = await World.make();
  for (let i = 0; i < 12; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await phone.saveProfile({ ...DEFAULT_PROFILE, weightUnit: 'kg' });
  await w.linkUp();
  await w.sync();
  await phone.clearAllData();
  assert.equal(memory.size, 0);
  await w.linkUp();
  await w.sync();
  assert.equal((await phone.getWorkouts()).length, 12);
  assert.equal((await phone.getProfile()).weightUnit, 'kg');
  assert.equal((await phone.getProfile()).sound, true, 'settings of its own keep their defaults');
  await agree(w);
});

test('restoring an older backup on the phone loses nothing', async () => {
  const w = await World.make();
  for (let i = 0; i < 10; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  await w.sync();
  const file = await phone.exportAllData();
  assert.ok(!file.includes(w.link!.key), 'the key is not in the backup');
  await phone.saveWorkout(workout('later', 50));
  await w.sync();
  await phone.importAllData(file);
  assert.equal((await phone.getWorkouts()).length, 10);
  await w.sync();
  assert.equal((await phone.getWorkouts()).length, 11);
  await agree(w);
});

test('a PC put back from an old copy does not delete from the phone', async () => {
  const w = await World.make();
  for (let i = 0; i < 9; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  await w.sync();
  const copies = path.join(w.pc.dir, 'backups');
  writeFileSync(path.join(copies, 'smick-2026-01-01.json'), JSON.stringify({ WORKOUTS: [workout('w0', 0, 10)], PC: { epoch: 'x', version: 1, changedAt: {} } }));
  for (const f of readdirSync(copies)) if (!f.includes('2026-01-01')) writeFileSync(path.join(copies, f), '{broken');
  writeFileSync(path.join(w.pc.dir, 'smick.json'), '{"WORKOUTS":[{"id":"w0"');
  await w.restartPc();
  assert.match(w.pc.notice!, /went back to the copy/);
  assert.equal(ids(w.pc.data.WORKOUTS).length, 1);
  assert.ok(readdirSync(w.pc.dir).some(f => f.startsWith('unreadable-')), 'the broken file is kept');
  await w.sync();
  await agree(w);
  assert.equal((await phone.getWorkouts()).length, 9);
  assert.equal((await phone.getWorkouts()).find(x => x.id === 'w0')!.exercises[0].sets[0].weight, 60);
});

test('an unreadable log on the phone stops the sync instead of looking empty', async () => {
  const w = await World.make();
  for (let i = 0; i < 9; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  await w.sync();
  memory.set('@ironforge/workouts', '[{"id":"w0"');
  await assert.rejects(w.sync(), /nothing was synced/);
  assert.equal(ids(w.pc.data.WORKOUTS).length, 9);
});

test('a workout saved in the middle of a sync is never lost', async () => {
  const w = await World.make();
  for (let i = 0; i < 6; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  await w.sync();
  for (let i = 0; i < 60; i++) await w.pc.put(new Map([[`workout/p${i}`, workout(`p${i}`, 100 + i)]]), 'pc');
  const saves: Promise<unknown>[] = [];
  let n = 0;
  w.between = async () => {
    // Not waited for: the save and the sync are both under way at once.
    saves.push(phone.saveWorkout(workout(`mid${n}`, 200 + n)), phone.saveWorkout(workout('w1', 1, 60 + n)), phone.saveTemplate({ id: `t${n}`, name: 'x', exercises: [], muscleGroups: [], timesUsed: 0, createdAt: 'x' }));
    n++;
  };
  await w.sync();
  w.between = null;
  await Promise.all(saves);
  await w.sync(); await w.sync();
  await agree(w);
  const have = ids(await phone.getWorkouts());
  for (let i = 0; i < n; i++) assert.ok(have.includes(`mid${i}`), `mid${i}`);
  for (let i = 0; i < 60; i++) assert.ok(have.includes(`p${i}`), `p${i}`);
  assert.equal((await phone.getWorkouts()).find(x => x.id === 'w1')!.exercises[0].sets[0].weight, 60 + n - 1);
  assert.equal((await phone.getTemplates()).length, n);
});

test('too big a log for the phone is refused whole', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('w0', 0));
  await w.linkUp();
  await w.sync();
  const big = 'x'.repeat(9000);
  await w.pc.put(new Map(Array.from({ length: 220 }, (_, i) => [`workout/b${i}`, workout(`b${i}`, i, 60, { notes: big })])), 'pc');
  await assert.rejects(w.sync(), /more workouts than this phone can keep/);
  assert.deepEqual(ids(await phone.getWorkouts()), ['w0']);
});

test('linking: a wrong code is refused, guesses run out, and nothing secret is sent', async () => {
  const w = await World.make();
  await assert.rejects(linkTo(w.post, { ...w.host.hello(), address: '' }, '123456', 'P'), /choose Show the code/);
  let { code } = w.host.openLinking();
  const wrong = (c: string) => String((Number(c) + 1) % 1000000).padStart(6, '0');
  for (let i = 0; i < 5; i++) await assert.rejects(linkTo(w.post, { ...w.host.hello(), address: '' }, wrong(code), 'P'), WrongCode);
  assert.notEqual(w.host.currentCode()!.code, code, 'the code changes after five guesses');
  let shut = false;
  for (let i = 0; i < 16 && !shut; i++) {
    const now = w.host.currentCode();
    await linkTo(w.post, { ...w.host.hello(), address: '' }, now ? wrong(now.code) : '000000', 'P').catch(e => { shut = /choose Show the code/.test(e.message); });
  }
  assert.ok(shut, 'and linking shuts after twenty');
  assert.equal(w.pc.phones().length, 0);
  w.sent = [];
  code = w.host.openLinking().code;
  await w.linkUp();
  assert.equal(w.pc.phones().length, 1);
  assert.equal(w.pc.phones()[0].key, w.link!.key);
  assert.ok(!w.sent.join().includes(w.link!.key));
  assert.equal(w.host.currentCode(), null, 'the code works once');
  await phone.saveWorkout(workout('w1', 1));
  await w.sync();
  assert.ok(!readFileSync(path.join(w.pc.dir, 'smick.json'), 'utf8').includes(w.link!.key), 'and the key stays out of the workouts file, which Claude and backups read');
});

test('messages can not be read, replayed, altered or sent by someone else', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('secret-session', 0));
  await w.linkUp();
  w.sent = [];
  await w.sync();
  assert.ok(!w.sent.join().includes('secret-session'));
  const puts = w.sent.map(s => JSON.parse(s));
  await w.pc.put(new Map([['workout/secret-session', null]]), 'pc');
  for (const m of puts) await w.host.talk(m);
  assert.equal(ids(w.pc.data.WORKOUTS).length, 0, 'old messages do nothing');
  assert.equal((await w.host.talk({ ...puts[0], box: puts[0].box.replace(/^./, (c: string) => (c === 'A' ? 'B' : 'A')) })).status, 401);
  const stranger = new Line({ ...w.link!, key: 'ab'.repeat(32) }, w.post);
  await assert.rejects(stranger.open(), Unlinked);
  await w.pc.forgetPhone(w.link!.phone);
  await assert.rejects(w.sync(), Unlinked);
});

test('a link is safe the moment it is made: the data folder alone is enough', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('w1', 1));
  await w.linkUp();
  const copy = newDir();
  cpSync(w.pc.dir, copy, { recursive: true });
  w.pc = await Store.open(copy);
  w.host = new Host(w.pc);
  await w.sync();
  assert.deepEqual(ids(w.pc.data.WORKOUTS), ['w1']);
});

test('a PC restarted half-way carries on', async () => {
  const w = await World.make();
  for (let i = 0; i < 100; i++) await phone.saveWorkout(workout(`w${i}`, i));
  await w.linkUp();
  let n = 0;
  w.between = async () => { if (++n === 4) await w.restartPc(); };
  await w.sync();
  w.between = null;
  await w.sync();
  await agree(w);
  assert.equal(ids(w.pc.data.WORKOUTS).length, 100);
});

test('a save the PC could not write is not reported as saved', async () => {
  const w = await World.make();
  await phone.saveWorkout(workout('a', 1));
  await w.linkUp();
  const real = (w.pc as any).write;
  (w.pc as any).write = async () => { throw new Error('The disk is full.'); };
  await assert.rejects(w.sync(), /disk is full/);
  assert.equal(Object.keys(w.pc.prints()).length, 0);
  (w.pc as any).write = real;
  await w.sync();
  await agree(w);
  assert.deepEqual(ids(w.pc.data.WORKOUTS), ['a']);
});

test('fingerprints ignore the order of fields and follow the content', () => {
  assert.equal(fingerprint({ a: 1, b: [1, { c: 2, d: undefined }] }), fingerprint({ b: [1, { c: 2 }], a: 1 }));
  const seen = new Set(Array.from({ length: 50000 }, (_, i) => fingerprint({ id: i, w: i % 7 })));
  assert.equal(seen.size, 50000);
});

test('the same workout changed while it is on its way: the change made meanwhile is kept', async () => {
  const nap = () => new Promise(r => setTimeout(r, 5));
  const kg = (ws: any[] | undefined, id: string) => ws!.find(x => x.id === id).exercises[0].sets[0].weight;
  for (const side of ['phone', 'pc'] as const) {
    const w = await World.make();
    await phone.saveWorkout(workout('a', 1));
    await w.linkUp();
    await w.sync();
    // Changed on the other side first, so that this round carries it over.
    if (side === 'phone') await w.pc.put(new Map([['workout/a', workout('a', 1, 70)]]), 'pc');
    else await phone.saveWorkout(workout('a', 1, 70));
    await nap();
    let n = 0;
    w.between = async () => {
      // After the list has been read and before the workout is put in place.
      if (++n !== (side === 'phone' ? 3 : 2)) return;
      if (side === 'phone') await phone.saveWorkout(workout('a', 1, 80));
      else await w.pc.put(new Map([['workout/a', workout('a', 1, 80)]]), 'pc');
    };
    const r = await w.sync();
    w.between = null;
    assert.ok(n >= 3, side);
    assert.equal(kg(side === 'phone' ? await phone.getWorkouts() : w.pc.data.WORKOUTS, 'a'), 80, `${side}: not written over`);
    if (side === 'pc') assert.equal(r.version, -1, 'and the phone knows to look again');
    await w.sync();
    await agree(w);
    assert.equal(kg(await phone.getWorkouts(), 'a'), 80, `${side}: the later change wins`);
  }
});
