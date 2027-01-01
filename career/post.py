"""Schedules the finished videos as reels on the Career Guider page and remembers it in career/log.json.
Secret FB_5_CAREER_GUIDER = {"page_id": "...", "page_token": "..."}. Without it, or with auto_post false, nothing is posted."""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "autopilot"))
from publish import GRAPH, TZ, fb_conf, fb_upload  # noqa: E402
from after import promo  # noqa: E402
import requests  # noqa: E402

CFG = json.loads((ROOT / "career/config.json").read_text(encoding="utf-8"))
LOG = ROOT / "career/log.json"


def slot(kind, log, now):
    """The next free time of this kind, at least 20 minutes ahead (Facebook needs 10)."""
    taken = {x.get("publish_at") for x in log}
    day = now.astimezone(TZ).replace(hour=0, minute=0, second=0, microsecond=0)
    for n in range(60):
        for t in sorted(CFG["times"][kind]):
            h, m = map(int, t.split(":"))
            d = (day + dt.timedelta(days=n)).replace(hour=h, minute=m)
            if d >= now + dt.timedelta(minutes=20) and d.isoformat() not in taken:
                return d
    raise RuntimeError("no free time")


def fixed(at, log, now):
    """The daily time of a video, or half an hour from now when the run is late."""
    h, m = map(int, at.split(":"))
    d = now.astimezone(TZ).replace(hour=h, minute=m, second=0, microsecond=0)
    if d < now + dt.timedelta(minutes=20):
        d = (now.astimezone(TZ) + dt.timedelta(minutes=35)).replace(second=0, microsecond=0)
    taken = {x.get("publish_at") for x in log}
    while d.isoformat() in taken:
        d += dt.timedelta(minutes=30)
    return d


def album(fb, q, when):
    """Posters of one set as one scheduled post with several pictures."""
    page, tok, ids = fb["page_id"], fb["page_token"], []
    for x in q["files"]:
        with open(ROOT / "out" / x["file"], "rb") as fh:
            r = requests.post(f"{GRAPH}/{page}/photos", files={"source": (x["file"], fh)},
                              data={"published": "false", "temporary": "true", "caption": x["caption"], "access_token": tok}, timeout=180).json()
        if "id" not in r:
            raise RuntimeError(f"poster upload failed: {r}")
        ids.append(r["id"])
    data = {"message": q["caption"] + promo("facebook"), "published": "false", "unpublished_content_type": "SCHEDULED",
            "scheduled_publish_time": int(when.timestamp()), "access_token": tok}
    data.update({f"attached_media[{i}]": json.dumps({"media_fbid": x}) for i, x in enumerate(ids)})
    r = requests.post(f"{GRAPH}/{page}/feed", data=data, timeout=120).json()
    if "id" not in r:
        raise RuntimeError(f"poster post failed: {r}")
    return r["id"]


def story(fb, q):
    """One picture as a story of the page. Goes out at once: Facebook has no time for stories."""
    page, tok, x = fb["page_id"], fb["page_token"], q["files"][0]
    with open(ROOT / "out" / x["file"], "rb") as fh:
        r = requests.post(f"{GRAPH}/{page}/photos", files={"source": (x["file"], fh)}, data={"published": "false", "access_token": tok}, timeout=180).json()
    if "id" not in r:
        raise RuntimeError(f"story picture failed: {r}")
    r = requests.post(f"{GRAPH}/{page}/photo_stories", data={"photo_id": r["id"], "access_token": tok}, timeout=120).json()
    if not r.get("success"):
        raise RuntimeError(f"story failed: {r}")
    return r.get("post_id", "")


def rows(name):
    p = ROOT / "out" / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


def main():
    log = json.loads(LOG.read_text(encoding="utf-8"))
    fb = fb_conf("5_Career_Guider")
    for row in rows("report.json") + rows("posters.json") + rows("stories.json") + rows("courses.json"):
        if row["state"] == "made":
            q = json.loads((ROOT / f"out/{row['id']}.json").read_text(encoding="utf-8"))
            now = dt.datetime.now(TZ)
            when = now.replace(microsecond=0) if q["kind"] == "story" else fixed(q["at"], log, now) if q.get("auto") else slot("roundup" if q.get("entries") else q["kind"], log, now)
            closes = dt.datetime.fromisoformat(q["closing"] + "T23:59:59+05:30")
            if not CFG["auto_post"] or not fb:
                row.update(state="waiting", why="auto_post is off" if fb else "FB_5_CAREER_GUIDER secret is missing")
            elif closes - when < dt.timedelta(hours=3 if q.get("auto") else 24) or (q.get("auto") and when.date() != now.date()):
                row.update(state="failed", why=f"would go out at {when.isoformat()}, too close to the closing day")
            else:
                try:
                    p = ROOT / f"out/{row['id']}.mp4"
                    row["facebook_id"] = story(fb, q) if q["kind"] == "story" else album(fb, q, when) if q["kind"] in ("poster", "course") else fb_upload(fb, p, {"facebook": {"type": "reel", "caption": q["article"] + promo("facebook")}, "youtube": {"title": q["title"]}}, when)
                    row.update(state="scheduled", publish_at=when.isoformat())
                except Exception as e:  # noqa: BLE001
                    row.update(state="failed", why=str(e)[:400].replace(fb["page_token"], "***"))
        if row["state"] == "failed" and "HTTP 429" in row.get("why", ""):
            row["state"] = "waiting"  # the free voices of the day are used up: it is made on the next run
        if row["state"] != "waiting":
            log.append(row)
            LOG.write_text(json.dumps(log[-800:], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")  # at once: a crash must not post it twice
        print(row["state"], row["id"], row.get("publish_at", ""), row.get("why", ""))
    LOG.write_text(json.dumps(log[-800:], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
