// Bundles the app: what runs behind the window, the window, and the add-on for Claude.
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const at = p => path.join(import.meta.dirname, p);
const dev = process.argv.includes('--dev');
const common = { bundle: true, minify: !dev, sourcemap: dev ? 'inline' : false, logLevel: 'warning', legalComments: 'linked', absWorkingDir: import.meta.dirname };
rmSync(at('out'), { recursive: true, force: true });
mkdirSync(at('out'));
const jobs = [
  build({ ...common, entryPoints: { main: at('src/main/main.ts') }, outdir: at('out'), platform: 'node', format: 'cjs', target: 'node24', external: ['electron'] }),
  build({ ...common, entryPoints: { preload: at('src/preload.ts') }, outdir: at('out'), platform: 'node', format: 'cjs', target: 'node24', external: ['electron'] }),
  build({ ...common, entryPoints: { app: at('src/ui/app.tsx') }, outdir: at('out'), platform: 'browser', format: 'iife', target: 'chrome140', jsx: 'automatic', loader: { '.woff2': 'file' }, assetNames: '[name]', define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' } }),
];
if (existsSync(at('src/mcp/server.ts'))) jobs.push(import('./claude-add-on.mjs').then(m => m.make(common)));
await Promise.all(jobs);
copyFileSync(at('src/ui/index.html'), at('out/index.html'));
