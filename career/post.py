"""Schedules the finished videos as reels on the Career Guider page and remembers it in career/log.json.
Secret FB_5_CAREER_GUIDER = {"page_id": "...", "page_token": "..."}. Without it, or with auto_post false, nothing is posted."""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "autopilot"))
from publish import TZ, fb_conf, fb_upload  # noqa: E402

CFG = json.loads((ROOT / "career/config.json").read_text(encoding="utf-8"))
LOG = ROOT / "career/log.json"


def slot(kind, log, now):
    """The next free time of this kind, at least 20 minutes ahead (Facebook needs 10)."""
    h, m = map(int, CFG["times"][kind].split(":"))
    taken = {x.get("publish_at") for x in log}
    d = now.astimezone(TZ).replace(hour=h, minute=m, second=0, microsecond=0)
    while d < now + dt.timedelta(minutes=20) or d.isoformat() in taken:
        d += dt.timedelta(days=1)
    return d


def main():
    log = json.loads(LOG.read_text(encoding="utf-8"))
    fb = fb_conf("5_Career_Guider")
    for row in json.loads((ROOT / "out/report.json").read_text(encoding="utf-8")):
        if row["state"] == "made":
            q = json.loads((ROOT / f"out/{row['id']}.json").read_text(encoding="utf-8"))
            now = dt.datetime.now(TZ)
            when = slot(q["kind"], log, now)
            closes = dt.datetime.fromisoformat(q["closing"] + "T23:59:59+05:30")
            if not CFG["auto_post"] or not fb:
                row.update(state="waiting", why="auto_post is off" if fb else "FB_5_CAREER_GUIDER secret is missing")
            elif closes - when < dt.timedelta(days=1):
                row.update(state="failed", why=f"would go out at {when.isoformat()}, too close to the closing day")
            else:
                try:
                    p = ROOT / f"out/{row['id']}.mp4"
                    row["facebook_id"] = fb_upload(fb, p, {"facebook": {"type": "reel", "caption": q["article"]}, "youtube": {"title": q["title"]}}, when)
                    row.update(state="scheduled", publish_at=when.isoformat())
                except Exception as e:  # noqa: BLE001
                    row.update(state="failed", why=str(e)[:400].replace(fb["page_token"], "***"))
        if row["state"] != "waiting":
            log.append(row)
        print(row["state"], row["id"], row.get("publish_at", ""), row.get("why", ""))
    LOG.write_text(json.dumps(log[-800:], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
