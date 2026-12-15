# Autopilot — Pause & Answer + Imagine What If (GitHub cloud)

தினமும் இலங்கை நேரம் **அதிகாலை 2:00** மணிக்கு GitHub cloud-இல் இது ஓடும். Laptop off ஆக இருந்தாலும் பரவாயில்லை.

1. Gemini → script எழுதும் (Quiz: தினமும் 2 Shorts; What-If: 5 நாளுக்கு ஒருமுறை 1 நீண்ட video + 4 Shorts = தினமும் ஒரு post).
2. Studio app (headless Chrome) → script-ஐச் சரிபார்க்கும்; பிழை இருந்தால் Gemini-யிடமே FIX கேட்கும்.
3. Gemini TTS → குரல்; app → MP4 render.
4. YouTube-இல் **private** ஆக ஏற்றும் (நீங்கள் மட்டும் பார்க்க).
5. உங்கள் phone-க்கு GitHub-இல் **"📦 Videos — approve?"** செய்தி வரும்.
6. நீங்கள் comment-இல் எழுதுவது:
   - `/approve` → எல்லாம் YouTube + Facebook-இல் அடுத்த நேர இடங்களில் schedule ஆகும் (Quiz 07:30 & 18:30, What-If 18:30).
   - `/approve 1 3` → அந்த எண்கள் மட்டும்; மற்றவை அழிக்கப்படும்.
   - `/reject` → எல்லாம் அழிக்கப்படும்.

---

## ஒருமுறை மட்டும் செய்ய வேண்டியவை (சுமார் 20 நிமிடம்)

### A. Repository உருவாக்குதல்
1. github.com → (hfareej5525-ux ஆக login) → மேலே **+** → **New repository**.
2. பெயர்: `channels-autopilot`.
3. **Public** தேர்வு செய்யுங்கள்.
   - Public = Actions நிமிடங்களும் video சேமிப்பும் இலவசம், வரம்பில்லை.
   - Private repo-வில் 500 MB சேமிப்பு வரம்பு உண்டு. நீண்ட What-If video ஒன்றே சுமார் 270 MB.
   - உங்கள் keys/tokens **Secrets**-இல் இருப்பதால் யாருக்கும் தெரியாது.
4. **Create repository** → "uploading an existing file" link.
5. Laptop-இல் `C:\Users\HP\Channels\_autopilot` folder-ஐத் திறந்து, அதன் **உள்ளே உள்ள எல்லாவற்றையும்** (`autopilot`, `skill`, `studio`, `package.json`, `SETUP_TA.md`, `.gitignore`) browser-க்குள் இழுத்து விடுங்கள் → **Commit changes**.
6. Workflow files (பாதுகாப்பு காரணமாக இவை தனி folder-இல் உள்ளன: `C:\Users\HP\Channels\_autopilot_workflows`):
   1. Repo → **Add file → Create new file**.
   2. பெயர் பெட்டியில் சரியாக `.github/workflows/make.yml` என்று type செய்யுங்கள் (`/` அழுத்தும்போது folder தானாக உருவாகும்).
   3. `_autopilot_workflows\make.yml`-ஐ Notepad-இல் திறந்து, எல்லாவற்றையும் copy → paste → **Commit changes**.
   4. அதே போல் `.github/workflows/approve.yml` ← `approve.yml`.

### B. Secrets (keys) சேர்த்தல் — chat-இல் ஒருபோதும் paste செய்ய வேண்டாம்
Repo → **Settings → Secrets and variables → Actions → New repository secret**. ஒவ்வொன்றுக்கும் Name, Secret இரண்டையும் நிரப்பி **Add secret** அழுத்துங்கள்.

| Name | Secret-க்குள் போட வேண்டியது |
|---|---|
| `GEMINI_API_KEY` | aistudio.google.com → **Get API key** → உங்கள் key |
| `YT_TOKEN_3_EDUCATION` | Laptop: `_tools\uploader\secrets\yt_3_Education.json` → Notepad-இல் திறந்து Ctrl+A, Ctrl+C → இங்கே paste |
| `FB_3_EDUCATION` | `_tools\uploader\secrets\fb_3_Education.json` முழு உள்ளடக்கம் |
| `FB_2_WHAT_IF` | `_tools\uploader\secrets\fb_2_What_If.json` முழு உள்ளடக்கம் |
| `YT_TOKEN_2_WHAT_IF` | What-If YouTube channel உருவாக்கிய பிறகு (கீழே C) |

### C. What-If YouTube channel (இன்னும் இல்லை)
1. YouTube → profile → **Create a channel** → பெயர் "Imagine What If". Banner/logo: `logo and banner` folder.
2. Laptop: **Channels Hub**-இல் What-If-க்கு YouTube link-ஐச் சேருங்கள். பிறகு `_tools\uploader\Connect YouTube.bat` ஓட்டுங்கள். Browser-இல் hfareej@gmail.com → **Imagine What If** channel → Allow அழுத்தினால் `secrets\yt_2_What_If.json` உருவாகும்.
3. அதன் உள்ளடக்கத்தை `YT_TOKEN_2_WHAT_IF` secret-ஆகச் சேருங்கள்.
4. `autopilot/config.json`-இல் `whatif.youtube_url`-க்கு channel link-ஐ எழுதுங்கள் (GitHub-இல் ✏️ edit → Commit).
5. அதுவரை What-If video-க்கள் Facebook-இல் மட்டும் போகும்.

### D. Phone அறிவிப்பு
1. **GitHub** app (Play Store) install → login.
2. Repo → மேலே **Watch → All Activity**.
3. App Settings → Notifications → ON.

### E. முதல் சோதனை
1. Repo → **Actions** tab. "Workflows aren't being run" எனக் கேட்டால் **I understand… enable** அழுத்துங்கள்.
2. **1 Make videos (daily)** → **Run workflow** → channel: `pa` → Run.
3. 15–30 நிமிடத்தில் **Issues**-இல் "📦 Videos … approve?" வரும்.
4. YouTube link-களைத் திறந்து பார்த்து `/approve` எழுதுங்கள்.
5. **2 Approve or reject** ஓடி, முடிவை அதே issue-இல் எழுதி மூடும்.
6. What-If-ஐயும் இதே போல் channel: `whatif` என்று ஒருமுறை சோதியுங்கள் (சுமார் 30–60 நிமிடம்).

---

## மாற்ற விரும்பினால் (`autopilot/config.json`)

| அமைப்பு | என்ன செய்கிறது |
|---|---|
| `pa.videos_per_day` | தினமும் Quiz videos எண்ணிக்கை (Gemini TTS இலவச அளவு ~10/நாள் என்பதால் 2–3 நல்லது) |
| `pa.times`, `whatif.times` | பதிவேற்ற நேரங்கள் (இலங்கை நேரம்) |
| `whatif.every_days` | எத்தனை நாளுக்கு ஒரு புதிய What-If |
| `pa.voice`, `whatif.voice` | குரல் (Puck, Charon, Kore, Fenrir…) |
| `gemini.text_models`, `gemini.tts_models` | Google பெயர் மாற்றினால் இங்கே புதுப் பெயர் |
| `enabled: false` | அந்த channel-ஐ நிறுத்த |

Skill மாற்றம்: `skill/pa/01_INSTRUCTIONS.md`, `skill/whatif/*.md`. Laptop-இல் மாற்றினால் இங்கும் upload செய்யுங்கள்.
Studio app மாற்றம்: `studio/pa.html` (= `3_Education\studio\index.html`), `studio/whatif.html` (= `2_What_If\studio\index.html`).

## பிரச்சனை வந்தால்

| அறிகுறி | தீர்வு |
|---|---|
| Issue-இல் "⚠ சில பகுதிகள் உருவாகவில்லை" | பெரும்பாலும் Gemini இலவச அளவு முடிந்தது → மறுநாள் தானாக மீண்டும் ஓடும் |
| "YouTube sign-in expired" / invalid_grant | Laptop-இல் `2 Setup YouTube.bat` மீண்டும் → புதிய json-ஐ secret-இல் மாற்றுங்கள் |
| Facebook code 190 / 200 | `3b Setup Facebook ALL pages.bat` மீண்டும் → `FB_…` secrets மாற்றுங்கள் |
| Approve செய்தும் ஒன்றும் நடக்கவில்லை | comment `/approve` என்றே தொடங்க வேண்டும், repo owner account-இலிருந்து; issue-இல் **autopilot** label இருக்க வேண்டும் |
| ஒரு நாள் video வேண்டாம் | Actions → 1 Make videos → **⋯ → Disable workflow** (மீண்டும் Enable செய்யலாம்) |

Video files 7 நாள் Actions-இல் இருக்கும். அதற்குள் approve செய்யுங்கள்.
