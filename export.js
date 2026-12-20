// Экспорт картинок для SCADA: node export.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const D = require('./drive.js');
const OUT = path.join(__dirname, 'out');
const SCALE = 1.5, FPS = 15;

const S = {
  dischargedOff: { theta: D.TH0, chargedFlag: false, b: 0 },
  chargedOff: { theta: D.TH1, chargedFlag: true, b: 0 },
  chargedOn: { theta: D.TH1, chargedFlag: true, b: 1 },
  dischargedOn: { theta: D.TH0, chargedFlag: false, b: 1 },
};
const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;

// анимации: [имя, часть, длительность, функция(q)->состояние]
const ANIMS = [
  ['breaker', 'charging_off', 6.0, q => Object.assign({ b: 0, ds: 1 }, D.charging(q), q >= 1 ? { motorOn: false } : {})],
  ['breaker', 'charging_on', 6.0, q => Object.assign({ b: 1, ds: 1 }, D.charging(q), q >= 1 ? { motorOn: false } : {})],
  ['breaker', 'closing', 1.2, q => Object.assign({ ds: 1 }, D.closing(Math.min(1, q * 1.25)), q >= 0.8 ? { theta: D.TH0, yc: false, closeLatch: 0, b: 1 } : {})],
  ['breaker', 'tripping_charged', 1.0, q => Object.assign({ ds: 1, theta: D.TH1, chargedFlag: true }, D.tripping(Math.min(1, q * 1.4)), q >= 0.72 ? { yt: false, tripLatch: 0, b: 0 } : {})],
  ['breaker', 'tripping_discharged', 1.0, q => Object.assign({ ds: 1, theta: D.TH0, chargedFlag: false }, D.tripping(Math.min(1, q * 1.4)), q >= 0.72 ? { yt: false, tripLatch: 0, b: 0 } : {})],
  ...[['off_to_on', 0, 1], ['on_to_off', 1, 0], ['off_to_earth', 0, -1], ['earth_to_off', -1, 0]].map(([n, a, z]) =>
    ['disconnector', n, 3.0, q => D.dsMove(a, z, q)]),
];
const STATICS = [
  ['breaker', '0_discharged_off', S.dischargedOff], ['breaker', '1_charged_off', S.chargedOff],
  ['breaker', '2_charged_on', S.chargedOn], ['breaker', '3_discharged_on', S.dischargedOn],
  ['disconnector', 'off', { ds: 0 }], ['disconnector', 'on', { ds: 1 }], ['disconnector', 'earth', { ds: -1 }],
];

function gif(dir, outFile, loop) {
  const pal = path.join(dir, 'pal.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'), '-vf', 'palettegen=max_colors=256:stats_mode=full', pal]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'), '-i', pal,
    '-lavfi', 'paletteuse=dither=sierra2_4a', '-loop', loop ? '0' : '-1', outFile]);
}

(async () => {
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'frames-'));
  const page = await browser.newPage({ deviceScaleFactor: SCALE, viewport: { width: 450, height: 850 } });
  async function shot(state, file) {
    const svg = D.render(state);
    await page.setContent(`<body style="margin:0;background:#000">${svg}</body>`);
    await page.locator('svg').screenshot({ path: file });
    return svg;
  }
  for (const [variant, labels, closeup] of [['with_labels', true, false], ['clean', false, false], ['closeup', false, true]]) {
    for (const part of (closeup ? ['breaker'] : ['breaker', 'disconnector'])) fs.mkdirSync(path.join(OUT, variant, part), { recursive: true });
    const partOf = part => part === 'breaker' ? (closeup ? 'closeup' : 'breaker') : 'ds';
    for (const [part, name, st] of STATICS.filter(x => !closeup || x[0] === 'breaker')) {
      const s = Object.assign({ labels, part: partOf(part), ds: 1 }, st);
      const svg = await shot(s, path.join(OUT, variant, part, name + '.png'));
      fs.writeFileSync(path.join(OUT, variant, part, name + '.svg'), svg);
    }
    for (const [part, name, dur, fn] of ANIMS.filter(x => !closeup || x[0] === 'breaker')) {
      const dir = fs.mkdtempSync(path.join(tmp, name + '-'));
      const n = Math.round(dur * FPS);
      for (let i = 0; i <= n; i++) {
        const st = Object.assign({ labels, part: partOf(part), t: i / FPS }, fn(i / n));
        await shot(st, path.join(dir, `f${String(i).padStart(4, '0')}.png`));
      }
      gif(dir, path.join(OUT, variant, part, name + '.gif'), false);
      fs.rmSync(dir, { recursive: true });
      console.log(variant, part, name);
    }
  }
  // полный демо-цикл
  const dir = fs.mkdtempSync(path.join(tmp, 'demo-'));
  const n = Math.round(D.SCEN_LEN * FPS);
  for (let i = 0; i < n; i++) await shot(D.stateAt(i / FPS, true), path.join(dir, `f${String(i).padStart(4, '0')}.png`));
  gif(dir, path.join(OUT, 'demo_full.gif'), true);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'), '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', path.join(OUT, 'demo_full.mp4')]);
  fs.rmSync(tmp, { recursive: true });
  await browser.close();
  console.log('done');
})();
