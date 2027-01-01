// career/queue/*.json -> checked voice -> video in out/.   node career/make.mjs [id ...]
import fs from 'node:fs'; import path from 'node:path'; import { CFG, problems, readLog } from './check.mjs'; import { speak, listen, cut } from './voice.mjs'; import { render } from './render.mjs'; import { photo } from './photo.mjs';
/** Voice of an item, refused unless the listening check is content with it. */
export async function voice(q, wavF) { const lines = q.scenes.map(s => s.say.trim()), text = lines.join('\n\n'); let why = ''; for (let a = 0; a < 2; a++) { fs.writeFileSync(wavF, await speak(text)); try { const x = cut(wavF, lines); if (x.dur > CFG.max_seconds + (q.auto ? 20 : 0)) throw new Error(`voice is ${x.dur.toFixed(0)} s, too long`); const h = await listen(wavF, text); if (!h.ok) throw new Error('voice differs: ' + h.problems.join('; ')); console.log(q.id, 'scenes', x.secs.join(' '), 'offsets', x.off.join(' ')); return { ...x, heard: h.heard }; } catch (e) { why = e.message; console.log(`  voice ${a + 1}: ${why}`); await new Promise(r => setTimeout(r, 25000)); } } throw new Error(why); }
if (process.argv[1]?.endsWith('make.mjs')) {
const only = process.argv.slice(2).filter(Boolean), log = readLog(), Q = 'career/queue', OUT = 'out'; fs.mkdirSync(OUT, { recursive: true }); const report = [];
for (const f of fs.readdirSync(Q).filter(x => x.endsWith('.json')).sort()) {
  const q = JSON.parse(fs.readFileSync(path.join(Q, f), 'utf8')); if (only.length ? !only.includes(q.id) : (log.some(x => x.id === q.id && x.state !== 'failed') || log.filter(x => x.id === q.id).length > 1)) continue; // a failed one gets one more chance on the next run
  const row = { id: q.id, kind: q.kind, title: q.title, source_url: q.source_url, closing: q.closing, ...(q.entries ? { entries: q.entries.map(x => ({ title: x.title, source_url: x.source_url })) } : {}), at: new Date().toISOString() };
  try {
    const p = problems(q, Date.now(), only.length ? [] : log); if (p.length) throw new Error('check: ' + p.join(' | '));
    const wavF = `${OUT}/${q.id}.wav`, c = await voice(q, wavF);
    const turn = log.length + report.length; q.look ??= { theme: turn % 7, layout: turn % 3 }; // never the look of the video before
    if (q.photo) try { const f = `${process.cwd()}/${OUT}/${q.id}.jpg`, ph = await photo(q.photo, f); q.photo_file = 'file://' + f; q.photo_credit = ph.credit; q.article += '\n\n' + ph.line; } catch (e) { console.log('  drawn picture instead,', e.message); }
    await render(q, c.secs, wavF, `${OUT}/${q.id}.mp4`); fs.writeFileSync(`${OUT}/${q.id}.json`, JSON.stringify({ ...q, seconds: c.secs, heard: c.heard }, null, 1)); report.push({ ...row, state: 'made', seconds: +c.secs.reduce((a, b) => a + b, 0).toFixed(1) }); console.log('✓', q.id);
  } catch (e) { report.push({ ...row, state: 'failed', why: e.message.slice(0, 500) }); console.log('✗', q.id, e.message); }
}
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1)); if (!report.length) console.log('nothing new');
}
