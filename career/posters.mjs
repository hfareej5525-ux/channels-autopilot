// Daily posters: every open job that is not in a video gets one poster; posters go out in sets (albums) through the day. No AI and no voice is used.
// node career/posters.mjs [--dry]      env DATA_DIR, TODAY as in daily.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
import { CFG, readLog } from './check.mjs'; import { choose, confirm, named, levelOf, topicOf, host } from './select.mjs'; import * as W from './words.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = 'out', DAY = 864e5, dry = process.argv.includes('--dry'), P = CFG.posters; fs.mkdirSync(OUT, { recursive: true });
const now = Date.now(), today = process.env.TODAY || new Date(now + 5.5 * 36e5).toISOString().slice(0, 10), plus = n => new Date(Date.parse(today) + n * DAY).toISOString().slice(0, 10), nth = Math.round(Date.parse(today) / DAY);
async function load(name) { const d = process.env.DATA_DIR; if (d) return JSON.parse(fs.readFileSync(`${d}/${name}`, 'utf8')); let why; for (let i = 0; i < 4; i++) { try { const r = await fetch(`${CFG.site}/data/${name}`, { signal: AbortSignal.timeout(30000), headers: { 'cache-control': 'no-cache' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { why = e.message; await new Promise(r => setTimeout(r, 8000 * (i + 1))); } } throw new Error(`website list ${name}: ${why}`); }
const data = await load('opportunities.json'), facts = (await load('facts.json').catch(() => ({ items: {} }))).items || {};
if (!Array.isArray(data.items) || data.items.length < 20 || data.updated < plus(-4)) throw new Error('the website list is empty, broken or old');
const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return []; } }, log = readLog();
// shown already: in an earlier poster, or in a video of the last 60 days (also one that is only being made today)
const shown = new Set([...log.filter(r => r.state === 'scheduled' && (r.kind === 'poster' || r.at > plus(-60))), ...rd(`${OUT}/report.json`)].flatMap(r => (r.entries || []).flatMap(e => [e.id, ...(e.ids || [])])));
const sets = P.times.map((at, i) => ({ id: `auto-${today}-poster${i + 1}`, at })).filter(s => !log.some(x => x.id === s.id && x.state === 'scheduled') && log.filter(x => x.id === s.id).length < 3);
let jobs = choose(data, facts, today).filter(o => o.kind === 'job' && o.deadline >= plus(P.min_days) && !o.ids.some(i => shown.has(i)));
const waiting = jobs.length; jobs.sort((a, b) => a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : b.score - a.score); jobs = jobs.slice(0, sets.length * P.per_set);
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(confirm)); jobs = jobs.filter(o => !o.earlier);
const safe = s => s && s.length <= 120 && !/https?:|www\.|\b0\d{9}\b/i.test(s), left = d => { const n = Math.round((Date.parse(d) - Date.parse(today)) / DAY); return n === 1 ? 'நாளை' : `இன்னும் ${n} நாள்`; };
const card = o => { const n = named(o), f = o.f, lv = W.NEED[levelOf(o)]; return { id: o.ids[0], ids: o.ids, name: n.name, who: n.who, closing: o.deadline, status: o.status, source_url: o.link, topic: topicOf(o, 'bag'), t: n.name, date: W.fullDate(o.deadline), left: left(o.deadline), ok: o.status === 'official', rows: [['தகைமை', lv ? lv[0] : 'அறிவிப்பில் பாருங்கள்'], f.count > 1 && ['வெற்றிடங்கள்', String(f.count)], n.more && ['வேறு பதவிகள்', `+${n.more}`], f.age && ['வயது', String(f.age)], f.how?.length && ['விண்ணப்பம்', f.how.map(h => W.HOW[h]).filter(Boolean).join(', ')]].filter(r => r && r[1]).slice(0, 4) }; };
const line = x => [`▪️ ${x.name}`, x.who && `   ${x.who}`, `   📅 கடைசி நாள்: ${x.date}`, `   ${x.ok ? '✅' : '⚠️'} ${W.LABEL[x.status]}`, `   🔗 ${x.source_url}`].filter(Boolean).join('\n');
const cards = jobs.map(card).filter(x => safe(x.name) && (!x.who || safe(x.who)) && /^https?:\/\//.test(x.source_url) && host(x.source_url)), rows = [];
// full sets first; one single leftover joins nothing and waits for tomorrow unless it is all there is
const groups = []; for (const s of sets) { const g = cards.splice(0, P.per_set); if (g.length) groups.push({ ...s, g }); }
let br, req = createRequire(import.meta.url);
for (const { id, at, g } of groups) {
  const un = g.some(x => !x.ok), row = { id, auto: true, kind: 'poster', at: new Date().toISOString(), title: `வேலைவாய்ப்பு போஸ்டர்கள் ${W.fullDate(today)}`, closing: g.map(x => x.closing).sort()[0], entries: g.map(({ id, ids, name, closing, status, source_url }) => ({ id, ids, name, closing, status, source_url })) };
  if (dry) { console.log('✓ plan', id, at, g.map(x => `\n   ${x.ok ? '✓' : '?'} ${x.closing} ${x.name} | ${x.who}`).join('')); }
  try {
    if (!br) { const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright'); br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] }); }
    const files = [];
    for (const [i, x] of g.entries()) {
      const V = { id: x.id, kind: 'job', topic: x.topic, no: i + 1, of: g.length, day: W.fullDate(today), look: { theme: (nth * 3 + P.times.indexOf(at) * 2 + i) % 7, layout: (nth + i) % 3 }, card: x }, f = path.join(here, `.poster-${process.pid}.html`), name = `${id}-${i + 1}.jpg`;
      fs.writeFileSync(f, `<!doctype html><meta charset=utf-8><link rel=stylesheet href="${pathToFileURL(process.env.ANEK_CSS || req.resolve('@fontsource-variable/anek-tamil/index.css'))}"><style>body{margin:0}svg{display:block;font-family:'Anek Tamil Variable',sans-serif}</style><svg id=s width=1080 height=1350 viewBox="0 0 1080 1350" xmlns="http://www.w3.org/2000/svg"></svg><script>window.V=${JSON.stringify(V).replace(/</g, '\\u003c')};window.D=[1]</script><script src="template.js"></script>`);
      const p = await br.newPage({ viewport: { width: 1080, height: 1350 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
      try { await p.goto(pathToFileURL(f).href); const end = await p.evaluate(async () => { await Promise.all([500, 600, 700, 800].map(w => document.fonts.load(w + ' 40px "Anek Tamil Variable"', 'அaக'))); await document.fonts.ready; let e = window.poster(); while (e > 1160 && V.card.rows.length > 1) { V.card.rows.pop(); e = window.poster(); } return e; }); if (errs.length) throw new Error(errs.join(' | ')); if (end > 1160) { console.log('  left out, too much text:', x.name); continue; } await p.evaluate(() => Promise.all([...document.querySelectorAll('image')].map(i => i.decode?.().catch(() => 0)))); await p.screenshot({ path: `${OUT}/${name}`, type: 'jpeg', quality: 93 }); files.push({ file: name, caption: line(x) + `\n\n🌐 ${CFG.site}/opportunities` }); } finally { await p.close(); fs.rmSync(f, { force: true }); }
    }
    if (!files.length) throw new Error('no poster could be drawn');
    const caption = [`💼 இன்றைய வேலைவாய்ப்புகள் | ${W.fullDate(today)}`, 'ஒவ்வொரு போஸ்டரிலும் ஒரு வேலை. உங்களுக்குத் தெரிந்த ஒருவருக்கு இதில் ஒன்று பொருந்தலாம், அனுப்பி விடுங்கள்.', g.map(line).join('\n\n'), un ? '⚠️ "உறுதிப்படுத்தப்படாதது" என்றால், அந்த நிறுவனத்தின் சொந்தப் பக்கத்தில் இதை எங்களால் உறுதிசெய்ய முடியவில்லை. விண்ணப்பிக்கும் முன் official website ஐப் பாருங்கள். யாருக்கும் பணம் கொடுக்க வேண்டாம்.' : '', `🌐 எல்லா வாய்ப்புகளும்: ${CFG.site}/opportunities`, 'Career Guider ஒரு சுயாதீன வழிகாட்டி, இந்த நிறுவனங்களின் page அல்ல.', '#CareerGuider #JobsSriLanka #வேலைவாய்ப்பு'].filter(Boolean).join('\n\n');
    fs.writeFileSync(`${OUT}/${id}.json`, JSON.stringify({ ...row, at, caption, files }, null, 1)); rows.push({ ...row, state: 'made' }); if (!dry) console.log('✓', id, files.length);
  } catch (e) { rows.push({ ...row, state: 'failed', why: String(e.message).slice(0, 300) }); console.log('✗', id, e.message); }
}
await br?.close(); fs.writeFileSync(`${OUT}/posters.json`, JSON.stringify(rows, null, 1)); console.log(`${waiting} jobs without a poster, ${rows.reduce((n, r) => n + r.entries.length, 0)} today`);
