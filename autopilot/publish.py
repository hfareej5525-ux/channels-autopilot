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
CH_KEY = {"3_Education": "pa", "2_What_If": "whatif"}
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
    c = CFG[CH_KEY[channel]]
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
            req = api.videos().insert(part="snippet,status", body=body,
                                      media_body=MediaFileUpload(str(f), chunksize=8 * 1024 * 1024, resumable=True))
            resp = None
            while resp is None:
                _, resp = req.next_chunk()
            it["youtube_id"] = resp["id"]
            it.setdefault("status", {})["youtube"] = "private-preview"
            print(f"[{ch}] YouTube preview (private): {resp['id']}  {y['title']}")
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
        prev = f"https://youtu.be/{it['youtube_id']}" if it.get("youtube_id") else "(YouTube token இல்லை)"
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
    times = CFG[CH_KEY[channel]]["times"]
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


def cmd_decide(out, comment):
    c = comment.strip().lower()
    approve = c.startswith("/approve")
    nums = set(int(x) for x in re.findall(r"\d+", c)) if approve else set()
    st = state()
    res = []
    for n, p, plan, it in numbered(out):
        ch = plan["channel"]
        api = yt(ch)
        keep = approve and (not nums or n in nums)
        title = it["youtube"]["title"]
        try:
            if not keep:
                if api and it.get("youtube_id"):
                    api.videos().delete(id=it["youtube_id"]).execute()
                res.append(f"🗑 {n}. {title} — நீக்கப்பட்டது")
                continue
            # long What-If videos go first, their shorts after them (the plan is already in that order)
            when = next_slot(st, ch)
            it["publish_at"] = when.isoformat()
            done = []
            if api and it.get("youtube_id"):
                api.videos().update(part="status", body={"id": it["youtube_id"], "status": {
                    "privacyStatus": "private", "publishAt": when.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                    "selfDeclaredMadeForKids": bool(it["youtube"].get("made_for_kids"))}}).execute()
                pl = yt_playlist(api, it["youtube"].get("playlist"))
                if pl:
                    try:
                        api.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": pl, "resourceId": {
                            "kind": "youtube#video", "videoId": it["youtube_id"]}}}).execute()
                    except Exception as e:
                        print("playlist:", e)
                done.append("YouTube")
            fb = fb_conf(ch)
            if fb:
                it["facebook_id"] = fb_upload(fb, p.parent / it["file"], it, when)
                done.append("Facebook")
            res.append(f"✅ {n}. {title} — {when.strftime('%d %b %H:%M')} ({' + '.join(done) or 'token இல்லை'})")
        except Exception as e:
            res.append(f"⚠ {n}. {title} — பிழை: {str(e)[:300]}")
        save_plan(p, plan)
    save_state(st)
    print("\n".join(res))


if __name__ == "__main__":
    cmd, out = sys.argv[1], sys.argv[2]
    if cmd == "stage":
        cmd_stage(out)
    elif cmd == "issue":
        cmd_issue(out, sys.argv[3])
    elif cmd == "decide":
        cmd_decide(out, sys.argv[3])
