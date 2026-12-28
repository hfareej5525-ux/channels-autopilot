"""Thafseer Tamil poster auto-poster (runs on GitHub Actions).
The Tafsir Studio app (phone) commits finished poster images to posters_in/<id>/ (poster_plan.json + images).
  python posters.py check   -> prints work=1 when there is something to ingest or post
  python posters.py run     -> ingest new posters, give each a time (60-90 min apart, 07:30-22:30 Sri Lanka time),
                               then post every poster whose time has come to YouTube (Posts) and the Facebook Page.
Secrets (env): YT_TOKEN_4_ISLAMIC_PHONE (OAuth token json), FB_4_ISLAMIC_PHONE ({"page_id":..,"page_token":..})
"""
import datetime as dt
import json
import os
import random
import shutil
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
INBOX, STORE, QUEUE = ROOT / "posters_in", ROOT / "posters", ROOT / "poster_queue.json"
TZ = ZoneInfo("Asia/Colombo")
GRAPH = "https://graph.facebook.com/v25.0"
OPEN, CLOSE = (7, 30), (22, 30)
MAX_TRIES = 4


def load():
    return json.loads(QUEUE.read_text(encoding="utf-8")) if QUEUE.exists() else []


def save(q):
    QUEUE.write_text(json.dumps(q, ensure_ascii=False, indent=1), encoding="utf-8")


def now():
    return dt.datetime.now(TZ)


def at(day, hm):
    return dt.datetime(day.year, day.month, day.day, hm[0], hm[1], tzinfo=TZ)


def in_window(t):
    return at(t.date(), OPEN) <= t <= at(t.date(), CLOSE)


def fit(t):
    """move a time into the daily window (07:30-22:30)"""
    if t < at(t.date(), OPEN):
        return at(t.date(), OPEN)
    if t > at(t.date(), CLOSE):
        return at(t.date() + dt.timedelta(days=1), OPEN)
    return t


def pending_inbox():
    return sorted(INBOX.glob("*/poster_plan.json")) if INBOX.exists() else []


def due_items(q):
    n = now()
    return [e for e in q if not e.get("finished") and dt.datetime.fromisoformat(e["due"]) <= n and e.get("tries", 0) < MAX_TRIES]


def ingest():
    q = load()
    known = {e["id"] for e in q}
    for pf in pending_inbox():
        plan = json.loads(pf.read_text(encoding="utf-8"))
        folder = pf.parent
        ch, batch = plan["channel"], plan.get("batch", folder.name)
        items = plan.get("items", [])
        # first poster time: the planned day at 07:30 (or 20 minutes from now), after any poster already waiting for this channel
        earliest = now() + dt.timedelta(minutes=20)
        start = earliest
        if plan.get("date"):
            y, m, d = map(int, plan["date"].split("-"))
            start = max(at(dt.date(y, m, d), OPEN), earliest)
        waiting = [dt.datetime.fromisoformat(e["due"]) for e in q if e["channel"] == ch and not e.get("finished")]
        if waiting and max(waiting) + dt.timedelta(minutes=60) > start and not plan.get("date"):
            start = max(waiting) + dt.timedelta(minutes=random.randint(60, 90))
        t = fit(start)
        avail = max(60, (at(t.date(), CLOSE) - t).total_seconds() / 60)
        hi = int(min(90, max(60, avail / max(1, len(items)))))   # many posters -> tighter (60 min), few -> up to 90 min
        dest = STORE / batch
        dest.mkdir(parents=True, exist_ok=True)
        for it in items:
            eid = f"{ch}/{batch}/{it['file']}"
            if eid in known:
                continue
            src = folder / it["file"]
            if not src.exists():
                parts = sorted(folder.glob(it["file"] + ".part*"))
                if not parts:
                    print("missing file", it["file"])
                    continue
                with open(dest / it["file"], "wb") as o:
                    for p in parts:
                        o.write(p.read_bytes())
            else:
                shutil.copy(src, dest / it["file"])
            q.append({"id": eid, "channel": ch, "batch": batch, "file": f"posters/{batch}/{it['file']}",
                      "caption": it.get("caption", ""), "yt_text": it.get("yt_text") or it.get("caption", ""),
                      "due": t.isoformat(), "done": {}, "tries": 0})
            print(f"queued {eid} -> {t.strftime('%d %b %H:%M')}")
            t = fit(t + dt.timedelta(minutes=random.randint(60, hi)))
        shutil.rmtree(folder, ignore_errors=True)
    save(q)
    return q


# ---------------- YouTube (Posts API) ----------------
_tok = {}


def yt_token(ch):
    if ch in _tok:
        return _tok[ch]
    raw = os.environ.get("YT_TOKEN_" + ch.upper(), "").strip()
    if not raw:
        _tok[ch] = None
        return None
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    info = json.loads(raw)
    creds = Credentials.from_authorized_user_info(info, info.get("scopes"))
    if not creds.valid:
        creds.refresh(Request())
    _tok[ch] = creds.token
    return creds.token


def yt_post(ch, path, text):
    import requests
    tok = yt_token(ch)
    if not tok:
        return None
    h = {"Authorization": "Bearer " + tok}
    r = requests.get("https://www.googleapis.com/youtube/v3/channels", params={"part": "id", "mine": "true"}, headers=h, timeout=60).json()
    cid = r["items"][0]["id"]
    with open(path, "rb") as fh:
        u = requests.post("https://www.googleapis.com/upload/youtube/v3/posts/image", params={"channelId": cid},
                          headers={**h, "Content-Type": "image/jpeg"}, data=fh.read(), timeout=120)
    if u.status_code >= 300:
        raise RuntimeError(f"YouTube image upload {u.status_code}: {u.text[:300]}")
    token = u.json()["imageUploadToken"]
    p = requests.post("https://www.googleapis.com/youtube/v3/posts", params={"part": "snippet,attachments"}, headers=h, timeout=60,
                      json={"snippet": {"channelId": cid, "textDisplay": text[:1000]},
                            "attachments": {"imageAttachments": [{"uploadToken": token}]}})
    if p.status_code >= 300:
        raise RuntimeError(f"YouTube post {p.status_code}: {p.text[:300]}")
    return p.json().get("id", "ok")


# ---------------- Facebook Page photo ----------------
def fb_photo(ch, path, caption):
    import requests
    raw = os.environ.get("FB_" + ch.upper(), "").strip()
    if not raw:
        return None
    j = json.loads(raw)
    with open(path, "rb") as fh:
        r = requests.post(f"{GRAPH}/{j['page_id']}/photos", files={"source": fh},
                          data={"caption": caption, "access_token": j["page_token"]}, timeout=120).json()
    if "id" not in r:
        raise RuntimeError(f"Facebook photo failed: {str(r)[:300]}")
    return r["id"]


def post_due(q):
    bad = 0
    for e in due_items(q):
        path = ROOT / e["file"]
        errs = []
        if not path.exists():
            e["finished"] = True
            continue
        for name, fn, text in (("youtube", yt_post, e["yt_text"]), ("facebook", fb_photo, e["caption"])):
            if e["done"].get(name):
                continue
            try:
                r = fn(e["channel"], path, text)
                e["done"][name] = r if r else "no-token"
            except Exception as ex:
                errs.append(f"{name}: {str(ex)[:250]}")
        if errs:
            e["tries"] = e.get("tries", 0) + 1
            e["err"] = errs
            bad += 1
            print("⚠", e["id"], " | ".join(errs))
        else:
            e["finished"] = True
            e.pop("err", None)
            path.unlink(missing_ok=True)
            print("✅ posted", e["id"], {k: ("ok" if v != "no-token" else "no token") for k, v in e["done"].items()})
        save(q)
    return bad


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "run"
    if cmd == "check":
        print("work=1" if pending_inbox() or due_items(load()) else "work=0")
    else:
        q = ingest()
        bad = post_due(q)
        sys.exit(1 if bad else 0)
