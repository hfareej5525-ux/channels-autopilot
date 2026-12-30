// A real photo from Wikimedia Commons: only public domain, CC0, CC BY and CC BY-SA, always with the author's name.
import fs from 'node:fs'; const UA = { 'user-agent': 'video-template/1.0' }, plain = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function get(u) { for (let a = 0; ; a++) { const r = await fetch(u, { headers: UA }); if (r.ok) return r; if (a > 3 || ![429, 500, 502, 503].includes(r.status)) throw new Error(`photo: HTTP ${r.status}`); await new Promise(x => setTimeout(x, Math.min(20, +r.headers.get('retry-after') || 4 * (a + 1)) * 1000)); } }
export async function photo(name, file) {
  const j = await (await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', titles: name, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1600' }))).json(), i = Object.values(j.query.pages)[0].imageinfo?.[0]; if (!i) throw new Error('photo: not found: ' + name);
  const m = i.extmetadata, lic = plain(m.LicenseShortName?.value); if (!/^(public domain|pd\b.*|cc0.*|cc[ -]by(-sa)?[ -]\d.*)$/i.test(lic)) throw new Error('photo: licence not allowed: ' + lic); if (i.width < 1000) throw new Error('photo: too small');
  fs.writeFileSync(file, Buffer.from(await (await get(i.thumburl || i.url)).arrayBuffer())); const who = plain(m.Artist?.value).slice(0, 40) || 'Wikimedia Commons'; return { credit: `${who}, ${lic}`, line: `📷 Photo: ${who}, ${lic} (${m.LicenseUrl?.value || 'Wikimedia Commons'}), cropped. ${i.descriptionurl}` };
}
// Pictures to choose from:  node career/photo.mjs "search words|File:Name.jpg"  -> out/photos (looked at before an item uses one)
if (process.argv[1]?.endsWith('photo.mjs')) { const D = 'out/photos'; fs.mkdirSync(D, { recursive: true }); const list = []; let n = 0;
  for (const w of process.argv.slice(2).join('|').split('|').map(x => x.trim()).filter(Boolean)) { let names = [w];
    if (!w.startsWith('File:')) try { names = (await (await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', list: 'search', srnamespace: '6', srlimit: '8', srsearch: w + ' filetype:bitmap' }))).json()).query?.search ?? []; names = names.map(x => x.title).filter(x => /\.(jpe?g|png)$/i.test(x)); } catch (e) { list.push({ w, why: e.message }); continue; }
    for (const name of names) { const f = `${String(++n).padStart(2, '0')}.jpg`; try { list.push({ f, name, search: w, ...await photo(name, `${D}/${f}`) }); } catch (e) { list.push({ name, why: e.message }); } await new Promise(r => setTimeout(r, 1500)); } }
  fs.writeFileSync(D + '/list.json', JSON.stringify(list, null, 1)); console.log(JSON.stringify(list, null, 1)); }
