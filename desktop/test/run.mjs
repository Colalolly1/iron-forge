// Bundles each test with the phone's storage swapped for one in memory, then runs them side by side.
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const out = mkdtempSync(path.join(tmpdir(), 'iron-forge-test-'));
const only = process.argv.slice(2);
const files = readdirSync(here).filter(f => f.endsWith('.test.ts') && (only.length === 0 || only.some(o => f.includes(o))));
await build({
  entryPoints: files.map(f => path.join(here, f)),
  outdir: out, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: 'inline',
  alias: { '@react-native-async-storage/async-storage': path.join(here, 'async-storage.ts') },
  external: ['node:*', 'electron'], logLevel: 'error',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
const t = spawn(process.execPath, ['--enable-source-maps', '--test', '--test-reporter=spec', ...files.map(f => path.join(out, f.replace('.ts', '.mjs')))], { stdio: 'inherit', env: { ...process.env, DESKTOP: path.dirname(here) } });
t.on('exit', code => { rmSync(out, { recursive: true, force: true }); process.exit(code ?? 1); });
