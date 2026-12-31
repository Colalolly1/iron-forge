// Draws icon.svg at the sizes Windows wants and packs them into icon.ico. Needs Playwright's Chromium.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
  const b = await chromium.launch(); const p = await b.newPage();
  const at = async s => {
    await p.setViewportSize({ width: s, height: s });
    // Small ones lose the inner groove, which only blurs there.
    const art = s <= 32 ? svg.replace(/<circle[^>]*r="77"[^>]*\/>/, '').replace('r="40"', 'r="52"').replace('r="23"', 'r="34"') : svg;
    await p.setContent(`<body style="margin:0;background:transparent">${art.replace('<svg ', `<svg width="${s}" height="${s}" style="display:block" `)}</body>`);
    return p.screenshot({ omitBackground: true });
  };
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const pics = []; for (const s of sizes) pics.push(await at(s));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  pics.forEach((d, i) => { const o = 6 + 16 * i, s = sizes[i] % 256; head[o] = s; head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(off, o + 12); off += d.length; });
  fs.writeFileSync(path.join(__dirname, 'icon.ico'), Buffer.concat([head, ...pics]));
  fs.writeFileSync(path.join(__dirname, 'icon.png'), await at(512)); fs.writeFileSync(path.join(__dirname, 'tray.png'), pics[3]);
  await b.close();
})();
