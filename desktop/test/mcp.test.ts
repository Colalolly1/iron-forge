// The add-on exactly as Claude gets it: packed, unpacked, started, asked.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { EXERCISES } from '../../src/data/exercises';
import { TOOLS } from '../src/mcp/tools';

const root = process.env.DESKTOP!;
const mcpb = (...args: string[]) => execFileSync(process.execPath, [path.join(root, 'node_modules/@anthropic-ai/mcpb/dist/cli/cli.js'), ...args], { encoding: 'utf8' });
const home = mkdtempSync(path.join(tmpdir(), 'iron-forge-mcp-'));
const data = path.join(home, 'Iron Forge', 'Data', 'iron-forge.json');
let client: Client;

const day = 86400000;
const at = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * day); d.setHours(9, 0, 0, 0); return d.toISOString(); };
const ex = (id: string) => EXERCISES.find(e => e.id === id)!;
const workout = (id: string, daysAgo: number, name: string, lifts: [string, number, number[]][], notes?: string) => ({
  id, name, startTime: at(daysAgo), endTime: at(daysAgo), duration: 50, totalVolume: 0, totalSets: 0, notes,
  exercises: lifts.map(([e, weight, reps], order) => ({ id: `${id}-${order}`, exerciseId: e, exercise: ex(e), order, sets: [{ id: 'w', setNumber: 0, weight: weight / 2, reps: 10, completed: true, isWarmup: true }, ...reps.map((r, i) => ({ id: `${i}`, setNumber: i + 1, weight, reps: r, completed: true }))] })),
});
const everything = () => ({
  WORKOUTS: [workout('new', 2, 'Push', [['bb-bench-press', 70, [8, 8, 7]]], 'Felt strong'), workout('mid', 30, 'Push', [['bb-bench-press', 65, [8, 8]]]), workout('old', 70, 'Push', [['bb-bench-press', 60, [8, 8]], ['rdl', 80, [8]]])],
  TEMPLATES: [{ id: 't', name: 'Push', days: [0, 1, 2, 3, 4, 5, 6], exercises: [{ exerciseId: 'bb-bench-press', sets: 3, targetReps: 8, order: 0 }], muscleGroups: [], timesUsed: 0, createdAt: at(80) }],
  MEASUREMENTS: [{ id: 'm', date: at(3), weight: 80.5, waist: 84 }], PROFILE: { weightUnit: 'kg', measurementUnit: 'cm', weeklyGoal: 3, startOfWeek: 1 }, PLAN: {},
});
const ask = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  return { text: r.content.map((c: any) => c.text).join('\n') as string, bad: !!r.isError };
};

before(async () => {
  const pack = path.join(root, 'out', 'iron-forge.mcpb');
  assert.ok(existsSync(pack), 'build the app first');
  mcpb('unpack', pack, path.join(home, 'add-on'));
  const manifest = JSON.parse(readFileSync(path.join(home, 'add-on', 'manifest.json'), 'utf8'));
  assert.match(mcpb('validate', path.join(home, 'add-on', 'manifest.json')), /passes/);
  const run = manifest.server.mcp_config;
  client = new Client({ name: 'test', version: '1' });
  // Windows gives a program its folder for saved data as APPDATA; nothing else is passed on.
  await client.connect(new StdioClientTransport({ command: process.execPath, args: run.args.map((a: string) => a.replace('${__dirname}', path.join(home, 'add-on'))), env: { APPDATA: home } }));
});
after(async () => { await client.close(); rmSync(home, { recursive: true, force: true }); });

test('before there is any data it says what to do', async () => {
  const r = await ask('training_overview');
  assert.match(r.text, /link the phone/);
  assert.equal(r.bad, false);
  assert.match((await ask('how_to_do_exercise', { exercise: 'romanian deadlift' })).text, /Steps:\n1\./);
});

test('every tool answers from the real file, and only reads', async () => {
  mkdirSync(path.dirname(data), { recursive: true });
  writeFileSync(data, JSON.stringify(everything()));
  const was = readFileSync(data);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), Object.keys(TOOLS).sort());
  assert.ok(tools.every(t => t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false));

  const o = await ask('training_overview');
  assert.match(o.text, /3 workouts since/);
  assert.match(o.text, /Chest 3, Triceps 1.5/);
  assert.match((await ask('list_workouts', { search: 'romanian' })).text, /^1 workout,.*\n- .*\[id old\]/);
  assert.match((await ask('list_workouts', { limit: 1 })).text, /3 workouts, showing 1 to 1/);
  assert.match((await ask('list_workouts', { to: '2001-01-01' })).text, /No workouts match/);
  const w = await ask('get_workout', { id: 'new' });
  assert.match(w.text, /Notes: Felt strong/);
  assert.match(w.text, /35 kg × 10 \(warm-up\); 70 kg × 8; 70 kg × 8; 70 kg × 7/);
  assert.match((await ask('get_workout')).text, /id new/);
  const h = await ask('exercise_history', { exercise: 'Bench' });
  assert.match(h.text, /^Barbell Bench Press: 3 sessions/);
  assert.match(h.text, /Best: 70 kg × 8/);
  assert.match((await ask('strength_progress', { range: 'all' })).text, /Chest: \+\d+%/);
  assert.match((await ask('personal_bests')).text, /Romanian Deadlift: 80 kg × 8.*done once/);
  assert.match((await ask('weekly_training', { weeks: 12 })).text, /no training/);
  assert.match((await ask('plan_and_templates')).text, /Push \(every Sunday, Monday/);
  assert.match((await ask('body_measurements')).text, /weight 80.5 kg, waist 84 cm/);
  assert.match((await ask('exercise_history', { exercise: 'zzz' })).text, /No exercise matches/);
  assert.ok((await ask('get_workout', { date: 'tomorrow' })).bad);
  assert.deepEqual(readFileSync(data), was);
});

test('it sees what was synced since it started', async () => {
  const d = everything();
  d.WORKOUTS.unshift(workout('newer', 0, 'Legs', [['rdl', 95, [8, 8]]]));
  writeFileSync(data, JSON.stringify(d));
  assert.match((await ask('get_workout')).text, /Legs.*id newer/);
});
