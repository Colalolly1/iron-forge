// Opens the real app with made-up workouts, visits every page and takes a picture of each.
// node test/window.mjs <program> <folder for the pictures> [arguments]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [program, shots, ...args] = process.argv.slice(2);
const dir = mkdtempSync(path.join(tmpdir(), 'iron-forge-window-'));
const data = path.join(dir, 'Data');
mkdirSync(data); mkdirSync(shots, { recursive: true });

const ex = (id, name, primaryMuscle, secondaryMuscles) => ({ id, name, primaryMuscle, secondaryMuscles, category: 'barbell', force: 'push' });
const days = [
  ['Push', [[ex('bb-bench-press', 'Barbell Bench Press', 'chest', ['triceps', 'front_delts']), 60, 0.8]]],
  ['Pull', [[ex('bb-row', 'Barbell Row', 'upper_back', ['lats', 'biceps']), 50, 0.6]]],
  ['Legs', [[ex('bb-squat', 'Barbell Back Squat', 'quads', ['glutes']), 80, 1.2], [ex('rdl', 'Romanian Deadlift', 'hamstrings', ['glutes', 'lower_back']), 70, 1]]],
];
const WORKOUTS = Array.from({ length: 60 }, (_, i) => {
  const [name, lifts] = days[i % 3];
  const t = new Date(Date.now() - (60 - i) * 2 * 86400000);
  return { id: `w${i}`, name, startTime: t.toISOString(), endTime: t.toISOString(), duration: 55, totalVolume: 0, totalSets: 0,
    exercises: lifts.map(([exercise, from, step], order) => ({ id: `w${i}-${order}`, exerciseId: exercise.id, exercise, order, sets: [0, 1, 2].map(s => ({ id: `${s}`, setNumber: s + 1, weight: from + Math.round(step * i / 3) * 2.5, reps: 8 - s, completed: true })) })) };
}).reverse();
writeFileSync(path.join(data, 'iron-forge.json'), JSON.stringify({ WORKOUTS, TEMPLATES: [], MEASUREMENTS: [{ id: 'm', date: new Date().toISOString(), weight: 80 }], PROFILE: { weightUnit: 'kg', weeklyGoal: 3, startOfWeek: 1 }, PLAN: {}, PC: { epoch: 'test', version: 1, changedAt: {} } }));

const port = 9000 + Math.floor(Math.random() * 900);
const app = spawn(program, [...args, `--remote-debugging-port=${port}`], { env: { ...process.env, IRON_FORGE_DIR: data, IRON_FORGE_PORT: '47999' }, stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const fail = why => { console.error(why); app.kill(); process.exit(1); };
setTimeout(() => fail('It took too long.'), 90000).unref();

let page;
for (let i = 0; i < 160 && !page; i++) {
  await wait(250);
  page = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).then(l => l.find(p => p.url.includes('index.html'))).catch(() => null);
}
if (!page) fail('The window did not open.');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let n = 0; const waiting = new Map(); const errors = [];
ws.onmessage = ({ data: m }) => {
  const r = JSON.parse(m);
  if (r.id) { waiting.get(r.id)?.(r.result ?? r); waiting.delete(r.id); }
  if (r.method === 'Runtime.exceptionThrown') errors.push(r.params.exceptionDetails.exception?.description ?? r.params.exceptionDetails.text);
};
const send = (method, params = {}) => new Promise(ok => { waiting.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
await send('Runtime.enable');
for (let i = 0; i < 80 && !(await run('!!document.querySelector(".nav")')); i++) await wait(250);

const heads = {};
for (const label of ['Overview', 'History', 'Lifts', 'Plan', 'Body', 'How to', 'Settings']) {
  await run(`[...document.querySelectorAll('.nav .go')].find(b => b.textContent === ${JSON.stringify(label)}).click()`);
  await wait(900);
  heads[label] = await run('document.querySelector("h1")?.textContent + " / " + document.querySelector(".main").innerText.length');
  const { data: png } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(shots, `${label.toLowerCase().replace(' ', '-')}.png`), Buffer.from(png, 'base64'));
}
await run('document.querySelector(".btn.small.hot")?.click()');
await wait(1500);
const code = await run('document.querySelector(".code")?.innerText.replace(/\\s/g, "")');
const hello = await fetch('http://127.0.0.1:47999/iron-forge/hello').then(r => r.json()).catch(e => String(e));
console.log(heads, { code: /^\d{6}$/.test(code ?? '') ? 'shown' : code, hello });
if (errors.length) fail(errors.join('\n'));
if (!/^\d{6}$/.test(code ?? '') || hello.app !== 'iron-forge') fail('Linking did not open.');
if (Object.values(heads).some(h => !h || h.startsWith('undefined'))) fail('A page came up empty.');
app.kill();
await wait(1500);
try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold a file open. */ }
console.log('Every page opened.');
process.exit(0);
