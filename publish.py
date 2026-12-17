"""Autopilot publishing (runs on GitHub).
  python autopilot/publish.py stage  out             -> upload every new video to YouTube as PRIVATE (preview only)
  python autopilot/publish.py issue  out <run_id>    -> print the approval message (markdown)
  python autopilot/publish.py decide out "<comment>" -> /approve [numbers] | /reject : schedule or delete
Secrets come from environment variables (GitHub Secrets):
  YT_TOKEN_3_EDUCATION, YT_TOKEN_2_WHAT_IF  = the whole text of secrets/yt_<channel>.json from the laptop
  FB_3_EDUCATION,       FB_2_WHAT_IF        = the whole text of secrets/fb_<channel>.json from the laptop
"""
import datetime as dt
import json
import os
import re
import sys
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

HERE = Path(__file__).resolve().parent
CFG = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
STATE_F = HERE / "slots.json"   # only the approve step writes this file
TZ = ZoneInfo(CFG.get("timezone", "Asia/Colombo"))
GRAPH, GRAPH_VIDEO = "https://graph.facebook.com/v25.0", "https://graph-video.facebook.com/v25.0"
CATEGORY = {"Education": "27", "Science & Technology": "28", "Entertainment": "24", "Film & Animation": "1"}
CH_KEY = {"3_Education": "pa", "2_What_If": "whatif", "1_Lantern_Coast": "lantern", "4_Islamic_Phone": "tafsir"}
SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube"]


def state():
    return json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}


def save_state(s):
    STATE_F.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")


def plans(out):
    for p in sorted(Path(out).glob("*/publish_plan.json")):
        yield p, json.loads(p.read_text(encoding="utf-8"))


def save_plan(p, j):
    p.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")


def env_name(prefix, channel):
    return prefix + channel.upper()


# ---------------- YouTube ----------------
_yt = {}


def yt(channel):
    if channel in _yt:
        return _yt[channel]
    raw = os.environ.get(env_name("YT_TOKEN_", channel), "").strip()
    if not raw:
        _yt[channel] = None
        return None
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build
    info = json.loads(raw)
    creds = Credentials.from_authorized_user_info(info, info.get("scopes") or SCOPES)
    if not creds.valid:
        creds.refresh(Request())
    _yt[channel] = build("youtube", "v3", credentials=creds, cache_discovery=False)
    return _yt[channel]


def yt_playlist(api, title, cache={}):
    if not title:
        return None
    if title in cache:
        return cache[title]
    page = None
    while True:
        r = api.playlists().list(part="snippet", mine=True, maxResults=50, pageToken=page).execute()
        for pl in r.get("items", []):
            if pl["snippet"]["title"] == title:
                cache[title] = pl["id"]
                return pl["id"]
        page = r.get("nextPageToken")
        if not page:
            break
    pl = api.playlists().insert(part="snippet,status", body={"snippet": {"title": title}, "status": {"privacyStatus": "public"}}).execute()
    cache[title] = pl["id"]
    return pl["id"]


def link_text(item, channel):
    c = CFG.get(CH_KEY.get(channel, ""), {})
    y, f = c.get("youtube_url", ""), c.get("facebook_url", "")
    d = item["youtube"].get("description", "")
    if f and f not in d:
        item["youtube"]["description"] = d.rstrip() + "\n\n📘 Facebook: " + f
    cap = item.get("facebook", {}).get("caption", "")
    if y and y not in cap:
        item["facebook"]["caption"] = cap.rstrip() + "\n\n▶ YouTube: " + y


def cmd_stage(out):
    for p, plan in plans(out):
        ch = plan["channel"]
        api = yt(ch)
        if api:
            from googleapiclient.http import MediaFileUpload
        for it in plan["items"]:
            link_text(it, ch)
            if it.get("youtube_id") or not api:
                continue
            y = it["youtube"]
            body = {"snippet": {"title": y["title"][:100], "description": y.get("description", "")[:4900],
                                "tags": y.get("tags", [])[:30], "categoryId": CATEGORY.get(y.get("category"), "27")},
                    "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": bool(y.get("made_for_kids"))}}
            f = p.parent / it["file"]
            for attempt in range(3):
                try:
                    req = api.videos().insert(part="snippet,status", body=body,
                                              media_body=MediaFileUpload(str(f), chunksize=8 * 1024 * 1024, resumable=True))
                    resp = None
                    while resp is None:
                        _, resp = req.next_chunk()
                    it["youtube_id"] = resp["id"]
                    it.setdefault("status", {})["youtube"] = "private-preview"
                    it.pop("stage_error", None)
                    print(f"[{ch}] YouTube preview (private): {resp['id']}  {y['title']}")
                    break
                except Exception as e:
                    it["stage_error"] = str(e)[:300]
                    print(f"[{ch}] YouTube upload failed (try {attempt + 1}/3): {e}")
                    time.sleep(30)
            save_plan(p, plan)
        if not api:
            print(f"[{ch}] no YouTube token secret ({env_name('YT_TOKEN_', ch)}) - YouTube skipped")


def numbered(out):
    n, rows = 0, []
    for p, plan in plans(out):
        for it in plan["items"]:
            n += 1
            rows.append((n, p, plan, it))
    return rows


def cmd_issue(out, run_id):
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    owner = repo.split("/")[0] if repo else ""
    rows = numbered(out)
    errs = (Path(out) / "errors.txt").read_text(encoding="utf-8").strip() if (Path(out) / "errors.txt").exists() else ""
    L = [f"@{owner} இன்றைய video-க்கள் தயார் ✅ — பார்த்துவிட்டு அனுமதி தாருங்கள்.", ""]
    for n, p, plan, it in rows:
        y = it["youtube"]
        prev = f"https://youtu.be/{it['youtube_id']}" if it.get("youtube_id") else (
            "(YouTube upload தோல்வி — approve செய்தால் மீண்டும் முயலும்)" if it.get("stage_error") else "(YouTube token இல்லை)")
        L.append(f"**{n}.** {plan.get('channel_name', plan['channel'])} · {it.get('format')} · **{y['title']}**  \n▶ {prev}")
    L += ["", "**எப்படி பதில் தருவது (இங்கே comment எழுதுங்கள்):**",
          "- `/approve` → எல்லாம் YouTube + Facebook-இல் schedule ஆகும்",
          "- `/approve 1 3` → 1, 3 மட்டும்; மற்றவை YouTube-இலிருந்து அழிக்கப்படும்",
          "- `/reject` → எல்லாம் அழிக்கப்படும்",
          "",
          f"Video files: https://github.com/{repo}/actions/runs/{run_id}" if repo else ""]
    if errs:
        L += ["", "⚠ சில பகுதிகள் உருவாகவில்லை:", "```", errs[:1500], "```"]
    L += ["", f"<!-- autopilot run={run_id} -->"]
    print("\n".join(L))


# ---------------- time slots ----------------
def next_slot(st, channel):
    times = CFG.get(CH_KEY.get(channel, ""), {}).get("times") or ["18:30"]
    last = st.get("slot_" + channel)
    now = dt.datetime.now(TZ) + dt.timedelta(hours=1)
    cand = max(now, dt.datetime.fromisoformat(last).astimezone(TZ) + dt.timedelta(minutes=1)) if last else now
    day = cand.date()
    for _ in range(400):
        for t in sorted(times):
            h, m = map(int, t.split(":"))
            d = dt.datetime(day.year, day.month, day.day, h, m, tzinfo=TZ)
            if d >= cand:
                st["slot_" + channel] = d.isoformat()
                return d
        day += dt.timedelta(days=1)
    raise RuntimeError("no slot")


# ---------------- Facebook ----------------
def fb_conf(channel):
    raw = os.environ.get(env_name("FB_", channel), "").strip()
    if not raw:
        return None
    j = json.loads(raw)
    return j if j.get("page_id") and j.get("page_token") else None


def fb_upload(fb, path, it, when):
    page, tok = fb["page_id"], fb["page_token"]
    ts = int(when.timestamp())
    cap = it["facebook"].get("caption", "")
    if it["facebook"].get("type", "reel") == "reel":
        r = requests.post(f"{GRAPH}/{page}/video_reels", data={"upload_phase": "start", "access_token": tok}, timeout=60).json()
        if "video_id" not in r:
            raise RuntimeError(f"reel start failed: {r}")
        vid, url = r["video_id"], r["upload_url"]
        with open(path, "rb") as fh:
            u = requests.post(url, headers={"Authorization": "OAuth " + tok, "offset": "0", "file_size": str(path.stat().st_size)},
                              data=fh, timeout=1800).json()
        if not u.get("success"):
            raise RuntimeError(f"reel upload failed: {u}")
        for a in range(5):
            f = requests.post(f"{GRAPH}/{page}/video_reels", data={"upload_phase": "finish", "video_id": vid, "video_state": "SCHEDULED",
                                                                   "scheduled_publish_time": ts, "description": cap, "access_token": tok}, timeout=120).json()
            if f.get("success"):
                return vid
            time.sleep(20)
        raise RuntimeError(f"reel schedule failed: {f}")
    with open(path, "rb") as fh:
        r = requests.post(f"{GRAPH_VIDEO}/{page}/videos", files={"source": (path.name, fh)},
                          data={"description": cap, "title": it["youtube"]["title"][:100], "published": "false",
                                "scheduled_publish_time": ts, "access_token": tok}, timeout=3600).json()
    if "id" not in r:
        raise RuntimeError(f"video upload failed: {r}")
    return r["id"]


def yt_insert_scheduled(api, path, it, when):
    from googleapiclient.http import MediaFileUpload
    y = it["youtube"]
    body = {"snippet": {"title": y["title"][:100], "description": y.get("description", "")[:4900],
                        "tags": y.get("tags", [])[:30], "categoryId": CATEGORY.get(y.get("category"), "27")},
            "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": bool(y.get("made_for_kids")),
                       "publishAt": when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")}}
    req = api.videos().insert(part="snippet,status", body=body,
                              media_body=MediaFileUpload(str(path), chunksize=8 * 1024 * 1024, resumable=True))
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    return resp["id"]


def cmd_decide(out, comment):
    """Safe to run again: every finished step is remembered in slots.json ("done"),
    so a second /approve only does the parts that failed the first time (no double posts)."""
    c = comment.strip().lower()
    approve = c.startswith("/approve")
    nums = set(int(x) for x in re.findall(r"\d+", c)) if approve else set()
    st = state()
    done_all = st.setdefault("done", {})
    res, problems = [], 0
    for n, p, plan, it in numbered(out):
        ch = plan["channel"]
        api = yt(ch)
        keep = approve and (not nums or n in nums)
        title = it["youtube"]["title"]
        key = f"{ch}/{it['file']}"
        rec = done_all.setdefault(key, {})
        try:
            if not keep:
                if rec.get("youtube") or rec.get("facebook"):
                    res.append(f"• {n}. {title} — ஏற்கனவே schedule ஆனது, மாற்றவில்லை")
                    continue
                if api and it.get("youtube_id") and not rec.get("deleted"):
                    api.videos().delete(id=it["youtube_id"]).execute()
                rec["deleted"] = True
                res.append(f"🗑 {n}. {title} — நீக்கப்பட்டது")
                continue
            if rec.get("when"):
                when = dt.datetime.fromisoformat(rec["when"])
            else:
                when = next_slot(st, ch)   # long What-If first, then its shorts (plan order)
                rec["when"] = when.isoformat()
            if when < dt.datetime.now(TZ) + dt.timedelta(minutes=20):
                when = next_slot(st, ch)
                rec["when"] = when.isoformat()
            it["publish_at"] = when.isoformat()
            parts, errs = [], []
            if api and not rec.get("youtube"):
                try:
                    if it.get("youtube_id"):
                        api.videos().update(part="status", body={"id": it["youtube_id"], "status": {
                            "privacyStatus": "private", "publishAt": when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                            "selfDeclaredMadeForKids": bool(it["youtube"].get("made_for_kids"))}}).execute()
                        vid = it["youtube_id"]
                    else:   # the preview upload had failed: upload now, already scheduled
                        vid = yt_insert_scheduled(api, p.parent / it["file"], it, when)
                    rec["youtube"] = vid
                    pl = yt_playlist(api, it["youtube"].get("playlist"))
                    if pl:
                        try:
                            api.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": pl, "resourceId": {
                                "kind": "youtube#video", "videoId": vid}}}).execute()
                        except Exception as e:
                            print("playlist:", e)
                except Exception as e:
                    errs.append("YouTube: " + str(e)[:200])
            if rec.get("youtube"):
                parts.append("YouTube")
            fb = fb_conf(ch)
            if fb and not rec.get("facebook"):
                try:
                    rec["facebook"] = fb_upload(fb, p.parent / it["file"], it, when)
                except Exception as e:
                    errs.append("Facebook: " + str(e)[:200])
            if rec.get("facebook"):
                parts.append("Facebook")
            if errs:
                problems += 1
                res.append(f"⚠ {n}. {title} — {when.strftime('%d %b %H:%M')} — முடிந்தது: {' + '.join(parts) or 'ஒன்றுமில்லை'}; பிழை: {' | '.join(errs)}")
            else:
                res.append(f"✅ {n}. {title} — {when.strftime('%d %b %H:%M')} ({' + '.join(parts) or 'token இல்லை'})")
        except Exception as e:
            problems += 1
            res.append(f"⚠ {n}. {title} — பிழை: {str(e)[:300]}")
        save_state(st)
    if len(done_all) > 3000:   # keep the memory small
        for k in list(done_all)[:-2000]:
            done_all.pop(k)
    save_state(st)
    if problems:
        res += ["", f"⚠ {problems} video-வில் பிழை. சரிசெய்த பிறகு (அல்லது சிறிது நேரம் கழித்து) மீண்டும் `/approve` எழுதுங்கள் — "
                "ஏற்கனவே முடிந்தவை மீண்டும் போகாது, மீதி மட்டும் செய்யப்படும்."]
    else:
        res += ["", "எல்லாம் முடிந்தது ✅ — இந்த நாளின் video files GitHub-இலிருந்து நீக்கப்படுகின்றன."]
    Path("decide_status.txt").write_text("problems" if problems else "ok")
    print("\n".join(res))


def cmd_inbox(inbox):
    """Videos sent from the Tafsir / Lantern apps (☁ Publish): already checked by you, so they are
    scheduled straight away (YouTube + Facebook) at the time the app planned, or the next free slot.
    Safe to run again: finished steps are remembered (slots.json "done"), nothing is posted twice."""
    st = state()
    done_all = st.setdefault("done", {})
    res, finished = [], []
    for p, plan in plans(inbox):
        folder, ch = p.parent, plan["channel"]
        api, fb = yt(ch), fb_conf(ch)
        bad = 0
        res.append(f"### {plan.get('channel_name', ch)} · {plan.get('batch', '')}")
        for it in plan["items"]:
            name = it["file"]
            parts = sorted(folder.glob(name + ".part*"))
            path = folder / name
            if parts and not path.exists():
                with open(path, "wb") as o:
                    for x in parts:
                        o.write(x.read_bytes())
            title = it["youtube"]["title"]
            rec = done_all.setdefault(f"{ch}/{plan.get('batch', '')}/{name}", {})
            try:
                link_text(it, ch)
                if rec.get("when"):
                    when = dt.datetime.fromisoformat(rec["when"])
                else:
                    want = it.get("publish_at")
                    when = dt.datetime.fromisoformat(want.replace("Z", "+00:00")).astimezone(TZ) if want else None
                    if not when or when < dt.datetime.now(TZ) + dt.timedelta(minutes=20):
                        when = next_slot(st, ch)
                    rec["when"] = when.isoformat()
                errs = []
                if api and not rec.get("youtube"):
                    try:
                        rec["youtube"] = yt_insert_scheduled(api, path, it, when)
                        pl = yt_playlist(api, it["youtube"].get("playlist"))
                        if pl:
                            try:
                                api.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": pl, "resourceId": {
                                    "kind": "youtube#video", "videoId": rec["youtube"]}}}).execute()
                            except Exception as e:
                                print("playlist:", e)
                        pin = it["youtube"].get("pinned_comment")
                        if pin:
                            try:
                                api.commentThreads().insert(part="snippet", body={"snippet": {"videoId": rec["youtube"],
                                    "topLevelComment": {"snippet": {"textOriginal": pin[:9000]}}}}).execute()
                            except Exception as e:
                                print("comment (can be added by hand later):", e)
                    except Exception as e:
                        errs.append("YouTube: " + str(e)[:200])
                if fb and not rec.get("facebook"):
                    try:
                        rec["facebook"] = fb_upload(fb, path, it, when)
                    except Exception as e:
                        errs.append("Facebook: " + str(e)[:200])
                got = [x for x, k in (("YouTube", "youtube"), ("Facebook", "facebook")) if rec.get(k)]
                miss = [x for x, ok in (("YouTube", api), ("Facebook", fb)) if not ok]
                if errs:
                    bad += 1
                    res.append(f"⚠ {title} — {when.strftime('%d %b %H:%M')} — முடிந்தது: {' + '.join(got) or 'ஒன்றுமில்லை'}; பிழை: {' | '.join(errs)}")
                else:
                    res.append(f"✅ {title} — {when.strftime('%d %b %H:%M')} ({' + '.join(got)})" + (f" · token இல்லை: {', '.join(miss)}" if miss else ""))
            except Exception as e:
                bad += 1
                res.append(f"⚠ {title} — பிழை: {str(e)[:300]}")
            save_state(st)
        if not bad:
            finished.append(folder.name)
    save_state(st)
    Path("finished.txt").write_text("\n".join(finished))
    left = len(list(plans(inbox))) - len(finished)
    if left:
        res += ["", f"⚠ {left} தொகுப்பில் பிழை — GitHub → Actions → **3 Publish inbox** → Run workflow அழுத்தினால் மீதி மட்டும் மீண்டும் முயலும் (இரட்டைப் பதிவு ஆகாது)."]
    Path("inbox_status.txt").write_text("problems" if left else "ok")
    print("\n".join(res))


if __name__ == "__main__":
    cmd, out = sys.argv[1], sys.argv[2]
    if cmd == "stage":
        cmd_stage(out)
    elif cmd == "issue":
        cmd_issue(out, sys.argv[3])
    elif cmd == "inbox":
        cmd_inbox(out)
    elif cmd == "decide":
        cmd_decide(out, sys.argv[3])
