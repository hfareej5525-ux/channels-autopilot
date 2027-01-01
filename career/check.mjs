// The rules every item must pass before a voice is made, and again before it goes to Facebook.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export const CFG = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
export const readLog = () => JSON.parse(fs.readFileSync(path.join(here, 'log.json'), 'utf8'));
const day = ms => new Date(ms + 5.5 * 36e5).toISOString().slice(0, 10);
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const T = ['ஜனவரி', 'பெப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஓகஸ்ட்', 'செப்டம்பர்', 'ஒக்டோபர்', 'நவம்பர்', 'டிசம்பர்'];
/** Sites that copy notices. They may lead to a notice but are never its source. */
const COPIES = /(^|\.)(gazette\.lk|plusinfo\.lk|gkiqmaster\.com|tamilguru\.lk|guruwaraya\.lk|ceylonvacancy\.com|governmentjobs\.lk|itpro\.lk|topjobs\.lk|facebook\.com|wa\.me|t\.me|youtube\.com|blogspot\.com)$/i;
export const TOPICS = ['plane', 'medical', 'computer', 'train', 'law', 'farm', 'book', 'bank', 'globe', 'gear', 'camera', 'bag', 'cap', 'star', 'clock'];
const dress = q => [...(q.topic && !TOPICS.includes(q.topic) ? ['topic: one of ' + TOPICS.join(', ')] : []), ...(q.photo && !/^File:.+\.(jpe?g|png)$/i.test(q.photo) ? ['photo: a Wikimedia Commons name, "File:....jpg"'] : [])];
export function problems(q, now = Date.now(), log = readLog()) { if (q.kind === 'map') return [...dress(q), ...weekly(q, now, log)]; if (q.auto) return [...dress(q), ...automatic(q, now, log)]; return [...dress(q), ...(q.entries ? roundup(q, now, log) : single(q, now, log))]; }
/** Several notices in one video: every one of them has its own official source, words and closing date. "closing" of the item is the earliest of them. */
function roundup(q, now, log) {
  const e = [], need = (ok, m) => { if (!ok) e.push(m); }, L = q.entries, a = q.article || '', sc = q.scenes || [];
  need(/^[a-z0-9-]{6,80}$/.test(q.id || ''), 'id'); need(['job', 'education', 'opportunity'].includes(q.kind), 'kind'); need(q.title && q.source_line, 'title, source_line'); need(L.length >= 2 && L.length <= 8, '2 to 8 entries');
  need(q.checked === day(now) || q.checked === day(now - 864e5), 'checked: must be today or yesterday'); need(!log.some(x => x.state === 'scheduled' && x.id === q.id), 'already posted');
  L.forEach((x, i) => { const n = `entry ${i + 1}: `; need(x.title && /^\d{4}-\d\d-\d\d$/.test(x.closing || ''), n + 'title, closing'); let host = ''; try { host = new URL(x.source_url).hostname; } catch { e.push(n + 'source_url'); } need(!COPIES.test(host), n + `copying site: ${host}`); need((x.evidence || '').length > 20, n + 'evidence'); need((Date.parse(x.closing + 'T23:59:59+05:30') - now) / 864e5 >= CFG.min_days_before_closing, n + 'closes too soon'); need(a.includes(x.source_url), n + 'link not in the article'); need(dateIn(x.closing, a), n + 'closing date not in the article'); });
  need(q.closing === L.map(x => x.closing).sort()[0], 'closing: must be the earliest of the entries');
  const shown = sc.filter(s => s.type === 'list').flatMap(s => s.items || []); need(sc[0]?.type === 'hook' && sc.at(-1)?.type === 'end' && !sc.some(s => s.type === 'date'), 'hook first, end last, no date scene'); need(L.every(x => shown.some(t => new RegExp(`(^|\\D)${+x.closing.slice(8)} ${MONTHS[+x.closing.slice(5, 7) - 1].slice(0, 3)}`, 'i').test(t))), 'lists: every entry shown with its date like "11 Jan"');
  sc.forEach((s, i) => { need((s.say || '').trim().length > 8 && !/\n/.test(s.say), `scene ${i + 1}: say`); if (s.type === 'list') need(s.items?.length <= 4 && s.items.every(x => x.length <= 90), `scene ${i + 1}: up to 4 short items`); });
  need(a.length > 200 && a.length < 4000 && a.includes(CFG.site) && /AI/.test(a), 'article: length, website link, AI voice'); return e;
}
/** The daily videos that are put together without any AI: every picture, sentence and link is compared with the notice it came from. */
function automatic(q, now, log) {
  const e = [], need = (ok, m) => { if (!ok) e.push(m); }, L = q.entries || [], a = q.article || '', sc = q.scenes || [], today = day(now), say = sc.map(s => s.say).join(' ');
  need(/^auto-\d{4}-\d\d-\d\d-(job|education|opportunity|closing)$/.test(q.id || ''), 'id'); need(q.checked === today && q.id.slice(5, 15) === today, 'must be made today'); need(!log.some(x => x.state === 'scheduled' && x.id === q.id), 'already posted today'); need(L.length >= 1 && L.length <= 9, '1 to 9 entries');
  need(sc[0]?.type === 'hook' && sc.at(-1)?.type === 'end', 'hook first, end last'); sc.forEach((s, i) => need((s.say || '').trim().length > 8 && !/[\n<>{}]|undefined|null|NaN|https?:/.test(s.say), `scene ${i + 1}: say`));
  const cards = sc.filter(s => s.type === 'card'), due = sc.filter(s => s.type === 'due').flatMap(s => s.items); need(cards.length + due.length === L.length, 'every entry is shown once');
  L.forEach((x, i) => { const n = `entry ${i + 1}: `, c = cards[i] || due[i] || {}; need(/^\d{4}-\d\d-\d\d$/.test(x.closing || '') && x.closing > today, n + 'closing date'); need(x.name?.length > 2 && c.t === x.name, n + 'name'); need(['official', 'unofficial'].includes(x.status), n + 'status'); need(c.ok === (x.status === 'official'), n + 'label on the picture'); let h = ''; try { h = new URL(x.source_url).hostname; } catch { e.push(n + 'link'); }
    if (x.status === 'official') need(!COPIES.test(h) && (x.evidence || '').length > 10, n + 'called confirmed without an official page'); need(a.includes(x.source_url) && dateIn(x.closing, a), n + 'link and date in the description'); if (c.date) need(c.date === `${+x.closing.slice(8)} ${MONTHS[+x.closing.slice(5, 7) - 1][0] + MONTHS[+x.closing.slice(5, 7) - 1].slice(1).toLowerCase()} ${x.closing.slice(0, 4)}`, n + 'date on the picture'); else need(+c.day === +x.closing.slice(8), n + 'day on the picture'); need(say.includes(T[+x.closing.slice(5, 7) - 1]) || q.day_word, n + 'month is not spoken'); });
  if (L.some(x => x.status === 'unofficial')) need(a.includes('உறுதிப்படுத்தப்படாதது') && say.includes('உறுதிப்படுத்தப்படாத'), 'unconfirmed notices must be called so'); need(a.length > 200 && a.length < 6000 && a.includes(CFG.site) && /AI/.test(a), 'description'); return e;
}
/** The weekly career map: only steps that exist in the website's career data, and numbers that were counted from its list. */
function weekly(q, now, log) {
  const e = [], need = (ok, m) => { if (!ok) e.push(m); }, sc = q.scenes || [], P = sc.filter(s => s.type === 'path'), S = sc.find(s => s.type === 'stats'), a = q.article || '', say = sc.map(s => s.say).join(' ');
  need(/^map-\d{4}-\d\d-\d\d-[a-z]+$/.test(q.id || ''), 'id'); need(q.checked === day(now), 'must be made today'); need(!log.some(x => x.state === 'scheduled' && x.id === q.id), 'already posted'); need(sc[0]?.type === 'hook' && sc.at(-1)?.type === 'end', 'hook first, end last'); need(P.length >= 2 && P.length <= 3 && P.every(s => s.steps.length >= 3 && s.steps.length <= 6), '2 or 3 ways of 3 to 6 steps');
  sc.forEach((s, i) => need((s.say || '').trim().length > 8 && !/[\n<>{}]|undefined|null|NaN|https?:/.test(s.say), `scene ${i + 1}: say`)); P.forEach((s, i) => need(s.steps.every(x => a.includes(x)), `way ${i + 1} is not in the description`)); if (S) need(S.rows.every(r => r[0] > 0 && say.includes(String(r[0])) && a.includes(String(r[0]))), 'numbers'); need(a.length > 200 && a.length < 6000 && a.includes(CFG.site) && /AI/.test(a), 'description'); return e;
}
const dateIn = (c, a) => { const [y, m, d] = c.split('-').map(Number); return new RegExp(`(^|\\D)0?${d}\\s*(${MONTHS[m - 1]}|${T[m - 1]})\\s*${y}`, 'i').test(a); };
function single(q, now, log) {
  const e = [], need = (ok, m) => { if (!ok) e.push(m); };
  need(/^[a-z0-9-]{6,80}$/.test(q.id || ''), 'id');
  need(['job', 'education', 'opportunity'].includes(q.kind), 'kind');
  need(/^\d{4}-\d\d-\d\d$/.test(q.closing || '') && !Number.isNaN(Date.parse(q.closing)), 'closing date missing');
  let host = ''; try { const u = new URL(q.source_url); host = u.hostname; need(u.protocol === 'https:' || u.protocol === 'http:', 'source_url'); } catch { e.push('source_url'); }
  need(!COPIES.test(host), `source is a copying site, not the official notice: ${host}`);
  need(typeof q.evidence === 'string' && q.evidence.length > 20, 'evidence: the words of the official notice that give the closing date');
  need(q.checked === day(now) || q.checked === day(now - 864e5), 'checked: must be today or yesterday');
  if (q.closing) need((Date.parse(q.closing + 'T23:59:59+05:30') - now) / 864e5 >= CFG.min_days_before_closing, `closes too soon or already closed: ${q.closing}`);
  need(!log.some(x => x.state === 'scheduled' && (x.id === q.id || x.source_url === q.source_url && x.title === q.title)), 'already posted');
  need(q.title && q.source_line, 'title, source_line');
  const sc = q.scenes || []; need(sc.length >= 4 && sc.length <= 8, '4 to 8 scenes');
  need(sc[0]?.type === 'hook' && sc.at(-1)?.type === 'end' && sc.some(s => s.type === 'date'), 'needs hook first, a date scene, end last');
  sc.forEach((s, i) => { need((s.say || '').trim().length > 8, `scene ${i + 1}: say`); need(!/\n/.test(s.say || ''), `scene ${i + 1}: say must be one line`); if (s.type === 'list') need(s.items?.length >= 1 && s.items.length <= 4 && s.items.every(x => x.length <= 90), `scene ${i + 1}: 1 to 4 short items`); });
  // the spoken date must be the closing date: its month in words, in the date scene
  if (q.closing) { const m = +q.closing.slice(5, 7) - 1, d = sc.find(s => s.type === 'date'); need(d && (d.say.includes(T[m]) || new RegExp(MONTHS[m], 'i').test(d.say)), `date scene must say the month ${T[m]}`); }
  const a = q.article || ''; need(a.length > 200 && a.length < 4000, 'article length'); need(a.includes(CFG.site), 'article: website link'); need(a.includes(q.source_url), 'article: official link');
  if (q.closing) { const [y, m, d] = q.closing.split('-').map(Number); need(new RegExp(`(^|\\D)0?${d}\\s*(${MONTHS[m - 1]}|${T[m - 1]})\\s*${y}`, 'i').test(a), 'article: closing date as "15 January 2027"'); }
  need(/AI/.test(a), 'article: say that the voice is AI');
  return e;
}
/** The calendar in the picture is drawn from the closing date itself, so it can never differ from it. */
export function withDate(q) { const [y, m, d] = q.closing.split('-').map(Number); return { ...q, scenes: q.scenes.map(s => (s.type === 'date' ? { ...s, day: String(d), month: MONTHS[m - 1], year: String(y) } : s)) }; }
if (process.argv[1] === fileURLToPath(import.meta.url)) { let bad = 0; for (const f of process.argv.slice(2)) { const p = problems(JSON.parse(fs.readFileSync(f, 'utf8'))); console.log(path.basename(f), p.length ? '✗ ' + p.join(' | ') : '✓'); bad += p.length; } process.exit(bad ? 1 : 0); }
