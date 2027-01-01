// One Gemini voice for the whole video, checked by listening back, and cut into scenes at its own pauses.
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { CFG } from './check.mjs';
const G = JSON.parse(fs.readFileSync(new URL('../autopilot/config.json', import.meta.url), 'utf8')).gemini, KEY = process.env.GEMINI_API_KEY || '';
const sleep = ms => new Promise(r => setTimeout(r, ms)), B = 'https://generativelanguage.googleapis.com/v1beta/models/';
async function ask(models, bodies, pick) {
  if (!KEY) throw new Error('GEMINI_API_KEY is missing'); let last = '';
  for (const m of models) for (const b of bodies) { for (let a = 0; a < 3; a++) {
    const r = await fetch(`${B}${m}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({}));
    if (r.ok) { const v = pick(j.candidates?.[0]?.content?.parts || []); if (v) return v; last = `${m}: empty answer`; continue; }
    last = `${m} HTTP ${r.status}: ${j.error?.message || ''}`; if (r.status === 429) { if (/per.?day|daily/i.test(last)) break; await sleep(65000); continue; } if (r.status >= 500) { await sleep(20000); continue; } break; }
    if (/HTTP (404|429)/.test(last)) break; }
  throw new Error('Gemini: ' + last.slice(0, 300));
}
function wav(pcm, rate) { if (pcm.subarray(0, 4).toString() === 'RIFF') return pcm; const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); }
export async function speak(text) {
  const gc = { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: CFG.voice } } } }, c = p => ({ contents: [{ role: 'user', parts: [p] }], generationConfig: gc });
  return ask(G.tts_models, [c({ text, speech_metadata: { style: CFG.style } }), { systemInstruction: { parts: [{ text: CFG.style }] }, ...c({ text }) }, c({ text: `${CFG.style}\n\n${text}` })],
    ps => { const d = ps.map(p => p.inlineData || p.inline_data).find(Boolean); return d && wav(Buffer.from(d.data, 'base64'), +(String(d.mimeType || d.mime_type).match(/rate=(\d+)/)?.[1] || 24000)); });
}
const words = ps => ps.filter(x => !x.thought).map(x => x.text || '').join('').trim(), gen = (parts, json) => [{ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0, ...(json ? { responseMimeType: 'application/json' } : {}) } }];
/** Another model writes down what it hears WITHOUT seeing the script; only then the two texts are compared. A bad result is heard once more by the other model, because a weak transcript is more common than a wrong voice. */
export async function listen(file, text) {
  const M = [...G.text_models].reverse(), data = fs.readFileSync(file).toString('base64'); let last;
  for (let n = 0; n < 2; n++) { const order = n ? [...M].reverse() : M;
    const heard = await ask(order, gen([{ inlineData: { mimeType: 'audio/wav', data } }, { text: 'Write down everything that is spoken in this recording from the first to the last second, word for word. It is spoken Sri Lankan Tamil mixed with English words. Write numbers and dates as they are spoken. Do not correct, shorten, complete or translate anything. Text only.' }]), words);
    const p = `HEARD is an automatic and imperfect transcript of a voice-over that was read from SCRIPT (spoken Sri Lankan Tamil with English words). Find only real faults of the voice-over.
"missing": sentences of SCRIPT with no counterpart at all in HEARD, copied exactly from SCRIPT. A sentence that is there with misspelt, similar sounding or slightly different words is NOT missing.
"facts": a date, number, amount, age, grade or the name of the institution whose VALUE is clearly different, as {"script":"...","heard":"..."}. The same value in digits, in number words or in other spelling is NOT a fault (35 = முப்பத்தஞ்சு, 2025 = இரண்டாயிரத்து இருபத்தஞ்சு, Grade Two = கிரேட் டு = Grade II).
"extra": instructions or sentences in HEARD that are not in SCRIPT, or a sentence spoken twice.
Empty lists when there is no fault. Answer JSON only: {"missing":[],"facts":[],"extra":[]}

SCRIPT:
${text}

HEARD:
${heard}`;
    const j = JSON.parse((await ask(M, gen([{ text: p }], true), words)).replace(/^```\w*|```$/g, '')); if (![j.missing, j.facts, j.extra].every(Array.isArray)) throw new Error('listening check gave no answer');
    const problems = [...j.missing.map(x => 'missing: ' + x), ...j.facts.map(x => `fact: ${x.script} / ${x.heard}`), ...j.extra.map(x => 'extra: ' + x)]; last = { ok: !problems.length, problems, heard }; if (last.ok) break; console.log(`  listening ${n + 1}: ${problems.join('; ')}\n    heard: ${heard.replace(/\s+/g, ' ')}`); }
  return last;
}
const weight = s => [...s.normalize('NFC').replace(/\b([A-Z])(?=[\s.,]|$)/g, '$1$1')].reduce((n, c) => n + (/[\u0BBE-\u0BCD\u0BD7]/.test(c) ? (c === '\u0BCD' ? -0.4 : 0.15) : /[அ-ஹ]/.test(c) ? 1 : /[A-Z]/.test(c) ? 1.3 : /[a-z]/.test(c) ? 0.5 : /\d/.test(c) ? 2.2 : /[.!?,]/.test(c) ? 1.6 : 0.1), 0);
/** Seconds of each scene. Scene borders are the pauses that lie nearest to where the text says they should be; long pauses are preferred. */
export function cut(file, lines) {
  const err = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.22', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const dur = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout;
  const st = [...err.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => +m[1]), en = [...err.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  let gaps = st.map((s, i) => ({ a: Math.max(0, s), b: en[i] ?? dur })); const lead = gaps[0]?.a < 0.05 ? gaps[0].b : 0, tail = gaps.length && gaps.at(-1).b > dur - 0.08 ? gaps.at(-1).a : dur;
  gaps = gaps.filter(g => g.a > lead + 0.3 && g.b < tail - 0.3); const n = lines.length - 1; if (gaps.length < n) throw new Error(`only ${gaps.length} pauses for ${n} scene changes`);
  // every sentence ends in a pause: the row of sentences is laid over the row of pauses so that each sentence gets about the time its length asks for
  const S = lines.flatMap((l, i) => { const p = l.split(/(?<=[.!?])\s+/).filter(Boolean); return p.map((x, k) => ({ w: Math.max(1, weight(x)), scene: k === p.length - 1 ? i : -1 })); });
  const W = S.reduce((x, y) => x + y.w, 0), N = S.length - 1, X = [{ a: lead, b: lead }, ...gaps, { a: tail, b: tail }], M = X.length, talk = (tail - lead - gaps.reduce((x, g) => x + g.b - g.a, 0)) / W, quiet = [0]; X.forEach((g, i) => (quiet[i + 1] = quiet[i] + g.b - g.a));
  const fitCost = (i, k, j) => { const have = X[j].a - X[k].b - (quiet[j] - quiet[k + 1]), wantS = S[i].w * talk; return have <= 0 ? 1e6 : (have - wantS) ** 2 / (wantS + 0.4); }, extra = (i, j) => (i === N ? 0 : -(S[i].scene >= 0 ? 0.5 : 0.25) * Math.min(0.8, X[j].b - X[j].a)), D = [], P = [], SKIP = 0.9;
  // a sentence may also run on without a pause (SKIP), but a scene border may not
  for (let i = 0; i <= N; i++) { D[i] = Array(M).fill(Infinity); P[i] = Array(M).fill(null); for (let j = 1; j < M; j++) { if ((i === N) !== (j === M - 1)) continue; for (let back = 1; back <= 3 && back <= i + 1; back++) { if (back > 1 && S.slice(i - back + 1, i).some(x => x.scene >= 0)) break; const w = S.slice(i - back + 1, i + 1).reduce((x, y) => x + y.w, 0), i0 = i - back; for (let k = i0 < 0 ? 0 : 1; k < (i0 < 0 ? 1 : j); k++) { const d0 = i0 < 0 ? 0 : D[i0][k]; if (d0 === Infinity) continue; const keep = S[i].w; S[i].w = w; const c = d0 + fitCost(i, k, j) + extra(i, j) + SKIP * (back - 1); S[i].w = keep; if (c < D[i][j]) { D[i][j] = c; P[i][j] = [i0, k]; } } } } }
  if (!(D[N][M - 1] < 1e6)) throw new Error('the pauses do not fit the sentences'); const at = [], off = []; for (let i = N, j = M - 1; i >= 0;) { if (S[i].scene >= 0 && i < N) at[S[i].scene] = Math.max(X[j].a + 0.1, X[j].b - 0.15); [i, j] = P[i][j]; }
  const mean = D[N][M - 1] / (N + 1); off.push(+mean.toFixed(2)); if (mean > 1.2 || at.length !== n) throw new Error('scene borders do not fit the voice (' + mean.toFixed(2) + ')');
  const ends = [...at, tail + 0.9]; return { secs: ends.map((x, i) => +(x - (i ? ends[i - 1] : 0)).toFixed(2)), dur, off, rate: W / (tail - lead) };
}
