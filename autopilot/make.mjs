// Autopilot: Gemini writes the script -> the studio app (headless Chrome) checks it -> Gemini TTS voice
// -> the studio renders the MP4s -> out/<batch>/ with publish_plan.json.   node autopilot/make.mjs [auto|pa|whatif]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'autopilot/config.json'), 'utf8'));
const STATE_F = path.join(ROOT, 'autopilot/state.json');
const state = fs.existsSync(STATE_F) ? JSON.parse(fs.readFileSync(STATE_F, 'utf8')) : {};
const OUT = path.join(ROOT, 'out');
const KEY0 = process.env.GEMINI_API_KEY || '';
let KEY = KEY0; /* each job may use its own key (own Google project = own free daily quota) */
const MOCK = process.env.AUTOPILOT_MOCK === '1';            // local test without Gemini
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const saveState = () => fs.writeFileSync(STATE_F, JSON.stringify(state, null, 1));
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/* ---------------- Gemini text ---------------- */
async function gemText(system, turns, { json = false } = {}) {
  if (MOCK) return MOCK_TEXT(system, turns, json);
  if (!KEY) throw new Error('GEMINI_API_KEY secret is missing');
  let last = '';
  for (const model of CFG.gemini.text_models) {
    for (let a = 0; a < 4; a++) {
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map((t, i) => ({ role: i % 2 ? 'model' : 'user', parts: [{ text: t }] })),
        generationConfig: Object.assign({ temperature: 0.9 }, json ? { responseMimeType: 'application/json' } : {})
      };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const t = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
          .filter(p => !p.thought).map(p => p.text || '').join('');
        if (t.trim()) return t;
        last = 'empty answer'; continue;
      }
      last = `${model} HTTP ${r.status}: ${(j.error && j.error.message) || ''}`;
      if (r.status === 404 || r.status === 400) break;               // try the next model name
      if (r.status === 429 || r.status >= 500) { log('Gemini busy, waiting…', last.slice(0, 120)); await sleep(30000 * (a + 1)); continue; }
      throw new Error(last);
    }
  }
  throw new Error('Gemini text failed: ' + last);
}
function codeBlock(t) {
  const m = [...t.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map(x => x[1]);
  return (m.sort((a, b) => b.length - a.length)[0] || t).trim();
}

/* ---------------- Gemini TTS (same request as the Tafsir app) ---------------- */
let lastTTS = 0;
async function gemTTS(text, style, voice) {
  if (MOCK) return MOCK_TTS(text);
  const gap = (CFG.gemini.tts_gap_seconds || 25) * 1000;
  const wait = lastTTS + gap - Date.now(); if (wait > 0) await sleep(wait);
  const gc = { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } };
  const shapes = [
    { contents: [{ role: 'user', parts: [{ text, speech_metadata: { style } }] }], generationConfig: gc },
    { contents: [{ role: 'user', parts: [{ text, speechMetadata: { style } }] }], generationConfig: gc },
    { systemInstruction: { parts: [{ text: style }] }, contents: [{ role: 'user', parts: [{ text }] }], generationConfig: gc }];
  let last = '';
  for (const model of CFG.gemini.tts_models) {
    for (const body of shapes) {
      for (let a = 0; a < 3; a++) {
        lastTTS = Date.now();
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) {
          const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
          const p = parts.find(x => x.inlineData || x.inline_data);
          if (!p) { last = 'no audio in answer'; break; }
          const d = p.inlineData || p.inline_data, m = String(d.mimeType || d.mime_type || '').match(/rate=(\d+)/);
          return wav(Buffer.from(d.data, 'base64'), m ? +m[1] : 24000);
        }
        last = `${model} HTTP ${r.status}: ${(j.error && j.error.message) || ''}`;
        if (r.status === 429) {
          if (/per.?day|daily|PerDay/i.test(last)) throw new Error('Gemini TTS daily free limit reached: ' + last);
          log('TTS per-minute limit, waiting 65 s'); await sleep(65000); continue;
        }
        if (r.status >= 500) { await sleep(20000); continue; }
        break;
      }
      if (/HTTP 404/.test(last)) break;                               // model name not found -> next model
    }
  }
  throw new Error('Gemini TTS failed: ' + last);
}
function wav(pcm, rate) {
  if (pcm.slice(0, 4).toString() === 'RIFF') return pcm;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/* ---------------- browser ---------------- */
async function openStudio(file, dir) {
  let browser;
  try { browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' }); }
  catch (e) { log('Google Chrome not found, using Playwright Chromium'); browser = await chromium.launch(); }
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(0);
  page.on('dialog', d => d.dismiss().catch(() => {}));                    // every confirm() = "No" (safe choice)
  page.on('pageerror', e => log('page error:', e.message));
  const saves = [];
  page.on('download', d => saves.push(d.saveAs(path.join(dir, d.suggestedFilename())).then(() => d.suggestedFilename()).catch(e => { console.log("save skipped:", e.message.slice(0,80)); return null; })));
  await page.goto(pathToFileURL(path.join(ROOT, 'studio', file)).href);
  await page.evaluate(() => { window.__copied = []; window.copy = async t => { window.__copied.push(String(t)); }; });
  return { browser, page, saves };
}
const lastCopy = page => page.evaluate(() => window.__copied[window.__copied.length - 1] || '');
const b64 = buf => buf.toString('base64');

/* ================= Pause & Answer ================= */
// a different mix of topics every day, so Gemini does not keep repeating questions that are already in the history
const PA_POOL = ['world geography', 'human body', 'space', 'animals', 'ocean life', 'inventions', 'famous scientists', 'world history', 'food and cooking', 'sports', 'languages and words', 'music', 'plants and nature', 'weather and earth', 'maths puzzles', 'technology', 'famous landmarks', 'everyday science', 'art', 'transport'];
const PA_TOPICS = PA_POOL.map(t => [Math.random(), t]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(x => x[1]).join(', ');
async function makePA() {
  const C = CFG.pa, sys = fs.readFileSync(path.join(ROOT, 'skill/pa/01_INSTRUCTIONS.md'), 'utf8');
  const tmp = path.join(OUT, '_pa'); fs.mkdirSync(tmp, { recursive: true });
  const { browser, page, saves } = await openStudio('pa.html', tmp);
  try {
    await page.waitForFunction(() => typeof doParse === 'function' && typeof ST === 'object');
    const batch = await page.evaluate(async ({ s, C, T }) => {
      if (s.pa_hist) await kset('hist', s.pa_hist);
      if (s.pa_mix) await kset('mixOff', s.pa_mix);
      ST.cfg = Object.assign({}, ST.cfg, { name: 'Pause & Answer', yt: C.youtube_url || '', fb: C.facebook_url || '' }); await kset('cfg', ST.cfg);
      const id = await newBatch(); await loadHist();
      $('#gN').value = C.videos_per_day; $('#gAud').value = C.audience; $('#gLong').checked = false; $('#gTopics').value = T;
      await $('#gCmd').onclick(); return id;
    }, { s: state, C, T: PA_TOPICS });
    const cmd = await lastCopy(page);
    log('P&A batch', batch, '— asking Gemini…');
    const turns = [cmd];
    let script = '', errs = ['not tried'];
    for (let attempt = 0; attempt < 5 && errs.length; attempt++) {
      const ans = await gemText(sys, turns); turns.push(ans); script = codeBlock(ans);
      errs = await page.evaluate(async t => { $('#src').value = t; await doParse(true); return ST.errs.slice(); }, script);
      if (errs.length) {
        log('script has', errs.length, 'errors -> FIX');
        await page.evaluate(() => $('#fixCopy').click()); turns.push(await lastCopy(page));
      }
    }
    if (errs.length) throw new Error('P&A script still has errors: ' + errs.slice(0, 3).join(' | '));
    const sv = await page.evaluate(async () => ({ hist: await kget('hist'), mix: await kget('mixOff') }));
    state.pa_hist = (sv.hist || []).slice(-1500); state.pa_mix = sv.mix;

    // voices: one Gemini TTS call per part (a part never crosses two videos)
    const parts = await page.evaluate(() => { renderChunks(); return chunks().map(ls => ls.map(l => l.text).join(`\n${PAUSE}\n`)); });
    const style = await page.evaluate(() => STYLE);
    for (let i = 0; i < parts.length; i++) {
      let ok = false;
      for (let a = 0; a < 2 && !ok; a++) {
        log(`P&A voice ${i + 1}/${parts.length}${a ? ' (again)' : ''}`);
        const w = await gemTTS(parts[i], style, C.voice);
        ok = await page.evaluate(async ({ i, d }) => {
          const ls = chunks()[i], u = Uint8Array.from(atob(d), c => c.charCodeAt(0));
          renderChunks(); await importChunk(ls, new File([u], `part${i}_${Date.now()}.wav`, { type: 'audio/wav' }), i);
          return ls.every(hasV);
        }, { i, d: b64(w) });
      }
      if (!ok) throw new Error(`P&A voice part ${i + 1} could not be split into lines`);
    }

    // render
    const nos = await page.evaluate(() => ST.V.map(V => V.no));
    for (const no of nos) {
      log('P&A render video', no);
      const name = await page.evaluate(async no => {
        await fontsReady(); const V = ST.V.find(v => v.no === no), r = await recordSmooth(V, 1);
        if (!r) throw new Error('this browser cannot encode MP4 (WebCodecs H.264 missing)');
        const name = fileBase(V) + '.' + r.ext; ST.rendered[V.no] = name; await kset('rend:' + ST.batch, ST.rendered);
        const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = name; document.body.append(a); a.click(); a.remove();
        return name;
      }, no);
      await sleep(500); log('  ✓', name);
    }
    await Promise.all(saves);
    const plan = await page.evaluate(() => buildPlan());
    const dir = path.join(OUT, '3_Education_' + batch); fs.mkdirSync(path.join(dir, 'videos'), { recursive: true });
    for (const it of plan.items) { const f = path.basename(it.file); fs.renameSync(path.join(tmp, f), path.join(dir, 'videos', f)); }
    plan.timezone = CFG.timezone;
    fs.writeFileSync(path.join(dir, 'publish_plan.json'), JSON.stringify(plan, null, 2));
    fs.writeFileSync(path.join(dir, 'script.txt'), script);
    state.pa_last = today(); saveState();
    log('P&A done:', plan.items.length, 'videos');
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}

/* ================= What If ================= */
async function makeWI() {
  const C = CFG.whatif, sk = path.join(ROOT, 'skill/whatif');
  const files = fs.readdirSync(sk).filter(f => f.endsWith('.md')).sort();
  const sys = files.map(f => (f.startsWith('01_') ? '' : `\n\n# KNOWLEDGE FILE ${f}\n`) + fs.readFileSync(path.join(sk, f), 'utf8')).join('');
  const done = state.wi_done || [], n = (state.wi_n || 1) + 1;
  const cat = C.categories[(state.wi_cat || 0) % C.categories.length];
  const pick = JSON.parse(codeBlock(await gemText('You choose topics for an English "What if…?" science YouTube channel.',
    [`Give ONE new, very clickable "What if…?" topic in category "${cat}" (see the bank below). It must be real science, safe for families, and different from all of these done topics: ${done.join('; ') || 'none'}.\nReply only JSON: {"topic": "What if …?"}\n\n` + fs.readFileSync(path.join(sk, '05_TOPIC_BANK.md'), 'utf8')], { json: true })));
  const HOOKS = ['Countdown', 'Second-person', 'Fake-calm', 'Number shock', 'Reverse', 'Myth-busting', 'Time-jump', 'Question-dare', 'Tiny-to-huge', 'Eyewitness', 'Impossible-image', 'Hidden cause'];
  const hook = HOOKS[(state.wi_hook || 0) % HOOKS.length];
  log('What-If topic:', pick.topic, '| hook style:', hook);
  const turns = [`PLAN ${pick.topic}\nHOOK STYLE: ${hook} (see 05_TOPIC_BANK hook styles)\nShorts: use different hook styles from 05_TOPIC_BANK.\nNumber this video #WHATIF ${n}.\nAlready done topics (never repeat): ${done.join('; ') || 'none'}`];
  turns.push(await gemText(sys, turns));
  turns.push('1');

  const tmp = path.join(OUT, '_wi'); fs.mkdirSync(tmp, { recursive: true });
  const { browser, page, saves } = await openStudio('whatif.html', tmp);
  try {
    await page.waitForFunction(() => window.WI && typeof loadScript === 'function');
    let script = '', errs = ['not tried'];
    for (let attempt = 0; attempt < 3 && errs.length; attempt++) {
      const ans = await gemText(sys, turns); turns.push(ans); script = codeBlock(ans);
      errs = await page.evaluate(async t => {
        if (!isScript(t)) return ['not a WHAT-IF script (no #WHATIF line)'];
        await loadScript(t, false); return parseScript(t).E;
      }, script);
      if (errs.length) { log('script has', errs.length, 'errors -> FIX'); turns.push('FIX\n' + errs.join('\n')); }
    }
    if (errs.length) throw new Error('What-If script still has errors: ' + errs.slice(0, 3).join(' | '));
    const id = await page.evaluate(() => CUR.id);

    const parts = await page.evaluate(() => { renderChunks(); return chunksOf().map(ls => ls.map(l => l.text).join(`\n${PAUSE}\n`)); });
    const style = await page.evaluate(() => styleText());
    for (let i = 0; i < parts.length; i++) {
      let ok = false;
      for (let a = 0; a < 2 && !ok; a++) {
        log(`What-If voice ${i + 1}/${parts.length}${a ? ' (again)' : ''}`);
        const w = await gemTTS(parts[i], style, C.voice);
        ok = await page.evaluate(async ({ i, d }) => {
          const ls = chunksOf()[i], u = Uint8Array.from(atob(d), c => c.charCodeAt(0));
          renderChunks(); await importChunk(ls, new File([u], `part${i}.wav`, { type: 'audio/wav' }), i);
          return ls.every(l => AU.voices[l.key]);
        }, { i, d: b64(w) });
      }
      if (!ok) throw new Error(`What-If voice part ${i + 1} could not be split into lines`);
    }

    // from here the app "saves to the folder": we catch those saves (videos are downloaded, the plan is kept)
    await page.evaluate(({ yt, fb }) => {
      window.__names = []; window.__plan = null;
      FS.ok = true;
      window.putFile = async (p, name, data) => {
        if (/\.mp4$/.test(name)) {
          window.__names.push(name);
          const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; document.body.append(a); a.click(); a.remove();
        } else if (name === 'publish_plan.json') window.__plan = await data.text();
      };
      window.getFile = async () => { throw new Error('no folder'); };
      window.wRenderFiles = async () => window.__names.slice();
      window.pubNow = () => {};
      wpubSave({ yt, fb, start: '', time: '18:30' });
    }, { yt: C.youtube_url || '', fb: C.facebook_url || '' });
    await page.evaluate(async () => { audioInit(); setStage('16:9', 1); rebuild(); await recordSmooth(0, CUR.TL.dur, { caps: $('#capChk').checked }, CUR.id + '_long_16x9'); });
    log('  ✓ long video');
    const nShorts = await page.evaluate(() => CUR.TL.shorts.length);
    for (let k = 0; k < nShorts; k++) {
      await page.evaluate(async k => { setStage('9:16', 1); rebuild(); const s = CUR.TL.shorts[k]; await recordSmooth(s.t0, s.t1, { short: s, caps: true }, CUR.id + '_short' + s.n + '_9x16'); }, k);
      log('  ✓ short', k + 1);
    }
    await Promise.all(saves);
    const planTxt = await page.evaluate(async () => {
      renderPublish(); const b = [...document.querySelectorAll('#pub button')].find(x => /Publish/.test(x.textContent)); b.click();
      for (let i = 0; i < 100 && !window.__plan; i++) await new Promise(r => setTimeout(r, 100)); return window.__plan;
    });
    if (!planTxt) throw new Error('publish plan was not made');
    const plan = JSON.parse(planTxt); plan.timezone = CFG.timezone;
    const dir = path.join(OUT, '2_What_If_' + id); fs.mkdirSync(path.join(dir, 'renders'), { recursive: true });
    for (const it of plan.items) { const f = path.basename(it.file); fs.renameSync(path.join(tmp, f), path.join(dir, 'renders', f)); }
    fs.writeFileSync(path.join(dir, 'publish_plan.json'), JSON.stringify(plan, null, 2));
    fs.writeFileSync(path.join(dir, 'script.txt'), script);
    state.wi_done = [...done, pick.topic].slice(-300); state.wi_n = n; state.wi_cat = (state.wi_cat || 0) + 1; state.wi_hook = (state.wi_hook || 0) + 1;
    state.wi_last = today(); saveState();
    log('What-If done:', plan.items.length, 'videos');
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
}

/* ---------------- main ---------------- */
const daysSince = d => d ? Math.round((Date.parse(today()) - Date.parse(d)) / 864e5) : 999;
const want = process.argv[2] || 'auto', jobs = [], fails = [];
if (CFG.pa.enabled && (want === 'pa' || want === 'auto')) jobs.push(['Pause & Answer', makePA]);
if (CFG.whatif.enabled && (want === 'whatif' || (want === 'auto' && daysSince(state.wi_last) >= CFG.whatif.every_days))) jobs.push(['What If', makeWI]);
fs.mkdirSync(OUT, { recursive: true });
for (const [name, fn] of jobs) {
  KEY = (name === 'Pause & Answer' ? process.env.GEMINI_KEY_PA : process.env.GEMINI_KEY_WI) || KEY0;
  try { await fn(); } catch (e) { log('✗', name, e.stack || e.message); fails.push(`${name}: ${e.message}`); }
}
fs.writeFileSync(path.join(OUT, 'errors.txt'), fails.join('\n'));
const made = fs.readdirSync(OUT).filter(d => fs.existsSync(path.join(OUT, d, 'publish_plan.json')));
log('batches made:', made.join(', ') || 'none');
process.exit(made.length ? 0 : (jobs.length ? 1 : 0));

/* ---------------- local test helpers (AUTOPILOT_MOCK=1) ---------------- */
function MOCK_TEXT(system, turns, json) {
  if (json) return '{"topic":"What if the Moon disappeared?"}';
  const f = process.env.MOCK_SCRIPT_PA && /Quiz Director/.test(system) ? process.env.MOCK_SCRIPT_PA : process.env.MOCK_SCRIPT_WI;
  return /Quiz Director/.test(system) || turns[turns.length - 1] === '1' ? '```text\n' + fs.readFileSync(f, 'utf8') + '\n```' : 'plan ok';
}
function MOCK_TTS(text) {
  const rate = 24000, paras = text.split(/\n\s*\n/), out = [];
  for (const p of paras) {
    const n = Math.max(1, Math.round(p.split(/\s+/).length / 2.6 * rate));
    const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 9) * (0.6 + 0.4 * Math.sin(i / 3000))), i * 2);
    out.push(b, Buffer.alloc(Math.round(1.2 * rate) * 2));
  }
  return Promise.resolve(wav(Buffer.concat(out), rate));
}
