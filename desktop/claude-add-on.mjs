// Packs what Claude uses to read the workouts into one file the Claude app installs.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { packExtension } from '@anthropic-ai/mcpb';

const at = p => path.join(import.meta.dirname, p);

export async function make(common) {
  const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
  const dir = at('out/claude');
  mkdirSync(path.join(dir, 'server'), { recursive: true });
  // Claude runs it with its own Node, which may be older than ours.
  const node = { ...common, sourcemap: false, legalComments: 'none', platform: 'node', format: 'cjs', target: 'node18' };
  await build({ ...node, entryPoints: [at('src/mcp/server.ts')], outfile: path.join(dir, 'server/index.js'), define: { VERSION: JSON.stringify(version) } });
  const { outputFiles } = await build({ ...node, format: 'esm', entryPoints: [at('src/mcp/tools.ts')], write: false });
  const { TOOLS } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
  writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
    manifest_version: '0.3',
    name: 'iron-forge',
    display_name: 'Iron Forge',
    version,
    description: 'Lets Claude read your Iron Forge workouts.',
    long_description: 'Ask Claude about your training: what you did, how your lifts are moving, what is planned and how to do an exercise. It reads the copy Iron Forge keeps on this PC and can\'t change anything.',
    author: { name: 'Iron Forge' },
    license: 'MIT',
    icon: 'icon.png',
    server: { type: 'node', entry_point: 'server/index.js', mcp_config: { command: 'node', args: ['${__dirname}/server/index.js'], env: {} } },
    tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description })),
    keywords: ['workouts', 'gym', 'strength'],
    compatibility: { platforms: ['win32', 'darwin', 'linux'], runtimes: { node: '>=18.0.0' } },
  }, null, 2));
  copyFileSync(at('assets/icon.png'), path.join(dir, 'icon.png'));
  if (!(await packExtension({ extensionPath: dir, outputPath: at('out/iron-forge.mcpb'), silent: true }))) throw new Error('The Claude add-on could not be packed.');
  rmSync(dir, { recursive: true });
}
