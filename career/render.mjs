// Draws a queue item as an MP4.  node career/render.mjs <item.json> <seconds,seconds,...> <voice.wav|-> <out.mp4> [frames t1,t2 dir]
import fs from 'node:fs'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module'; import { withDate } from './check.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), req = createRequire(import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const FONT = process.env.ANEK_CSS || req.resolve('@fontsource-variable/anek-tamil/index.css');
export async function render(item, secs, wav, outFile, still) {
  const tmp = fs.mkdtempSync('/tmp/career-'), page0 = path.join(here, `.page-${path.basename(tmp)}.html`);
  fs.writeFileSync(page0, `<!doctype html><meta charset=utf-8><link rel=stylesheet href="${pathToFileURL(FONT)}"><style>body{margin:0}svg{display:block;font-family:'Anek Tamil Variable',sans-serif}</style><svg id=s width=1080 height=1920 viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg"></svg><script>window.V=${JSON.stringify(withDate(item)).replace(/</g, '\\u003c')};window.D=${JSON.stringify(secs)}</script><script src="template.js"></script>`);
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  try {
    const open = async () => { const p = await br.newPage({ viewport: { width: 1080, height: 1920 } }); const errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(pathToFileURL(page0).href); await p.evaluate(async () => { await Promise.all([500, 600, 700, 800].map(w => document.fonts.load(w + ' 40px "Anek Tamil Variable"', 'அaக'))); await document.fonts.ready; window.draw(0.5); }); if (errs.length) throw new Error(errs.join(' | ')); return p; };
    if (still) { const p = await open(); fs.mkdirSync(still.dir, { recursive: true }); for (const t of still.at) { await p.evaluate(t => window.draw(t), t); await p.screenshot({ path: path.join(still.dir, String(Math.round(t * 10)).padStart(5, '0') + '.png') }); } return; }
    const total = secs.reduce((a, b) => a + b, 0), frames = Math.round(total * 30), N = 4, part = Math.ceil(frames / N), files = [];
    await Promise.all([...Array(N)].map(async (_, k) => {
      const p = await open(), f = path.join(tmp, `p${k}.mp4`); files[k] = f;
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', f], { stdio: ['pipe', 'inherit', 'inherit'] });
      const end = new Promise((r, j) => ff.on('close', x => (x ? j(new Error('ffmpeg ' + x)) : r())));
      for (let i = k * part; i < Math.min(frames, (k + 1) * part); i++) { await p.evaluate(t => window.draw(t), i / 30); if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 92 }))) await new Promise(r => ff.stdin.once('drain', r)); }
      ff.stdin.end(); await end;
    }));
    fs.writeFileSync(path.join(tmp, 'l.txt'), files.map(f => `file '${f}'`).join('\n'));
    const snd = wav && wav !== '-' ? ['-i', wav, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11,apad'] : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'l.txt'), ...snd, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '160k', '-t', String(frames / 30), '-movflags', '+faststart', outFile]);
  } finally { await br.close(); fs.rmSync(page0, { force: true }); fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , f, s, w, o, times, dir] = process.argv; await render(JSON.parse(fs.readFileSync(f, 'utf8')), s.split(',').map(Number), w, o, times ? { at: times.split(',').map(Number), dir } : null);
}
