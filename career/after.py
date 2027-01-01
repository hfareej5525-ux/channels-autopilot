"""After Facebook: 1. a phone notification at the time of each post, with a WhatsApp share button (app ntfy, no password; the secret name of the topic is in
career/notify.json or NTFY_TOPIC). 2. the same videos on TikTok, Instagram and YouTube through Buffer (secret BUFFER_API_KEY). Without topic or key that part is silent.
python career/after.py [--test]   --test sends one trial notification and lists the Buffer channels; it posts nothing."""
import base64
import datetime as dt
import json
import os
import sys
from pathlib import Path
from urllib.parse import quote

import requests

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "career/config.json").read_text(encoding="utf-8"))
LOG, TZ = ROOT / "career/log.json", dt.timezone(dt.timedelta(hours=5.5))
LINKS = CFG["links"]
NAME = {"closing": "நாளையோடு முடிபவை", "job": "வேலைவாய்ப்பு", "education": "கல்வி வாய்ப்பு", "opportunity": "புதிய வாய்ப்பு", "map": "Career Map", "poster": "வேலைவாய்ப்பு", "course": "திறன் பாடநெறிகள்"}
CALL = {"youtube": "▶️ YouTube", "facebook": "📘 Facebook", "whatsapp": "💬 WhatsApp channel", "instagram": "📸 Instagram", "tiktok": "🎵 TikTok"}


def promo(here):
    """The other places of Career Guider, the two main ones (YouTube, Facebook) first. A place without a link is left out."""
    got = [f"{CALL[k]}: {LINKS[k]}" for k in ("youtube", "facebook", "whatsapp") if k != here and LINKS.get(k)]
    return ("\n\n🔔 இதையும் Follow செய்யுங்கள்\n" + "\n".join(got)) if got else ""


def day(s):
    return dt.date.fromisoformat(s).strftime("%-d %B %Y")


def text(row):
    lines = [f"🔔 {NAME.get(row['kind'], 'Career Guider')}"]
    for e in row.get("entries", [])[:4]:
        if e.get("name"):
            lines.append(f"▪️ {e['name'][:70]}" + (f" (கடைசி நாள் {day(e['closing'])})" if e.get("closing") else ""))
    if len(lines) == 1:
        lines.append(row.get("title", "")[:120])
    return "\n".join(lines)


def fb_link(row):
    i = row["facebook_id"]
    return f"https://www.facebook.com/{i}" if row["kind"] in ("poster", "course") else f"https://www.facebook.com/reel/{i}"


# ---------------- phone ----------------
def topic():
    f = ROOT / "career/notify.json"
    return os.environ.get("NTFY_TOPIC", "").strip() or (json.loads(f.read_text(encoding="utf-8"))["topic"] if f.exists() else "")


# whatsapp:// lets Android ask which WhatsApp (normal or Business); wa.me always went to the Business app
def push(name, title, body, link, when=None):
    share = f"{body}\n\n👉 {link}\n🌐 {CFG['site']}" + (f"\n💬 {LINKS['whatsapp']}" if LINKS.get("whatsapp") else "")
    msg = {"topic": name, "title": title, "message": body, "click": link, "priority": 4, "tags": ["loudspeaker"],
           "actions": [{"action": "view", "label": "WhatsApp Share", "url": "whatsapp://send?text=" + quote(share), "clear": True},
                       {"action": "copy", "label": "Copy", "value": share}, {"action": "view", "label": "Post", "url": link}]}
    if when and when > dt.datetime.now(TZ) + dt.timedelta(seconds=30):
        msg["delay"] = str(int(when.timestamp()))
    r = requests.post("https://ntfy.sh/", json=msg, timeout=60)
    if not r.ok:
        raise RuntimeError(f"ntfy {r.status_code}: {r.text[:200]}")
    return r.json().get("id")


def wanted(row):
    at = row["publish_at"][11:16]
    return row["kind"] in CFG["notify"]["kinds"] or (row["kind"] == "poster" and at in CFG["notify"]["poster_times"])


# ---------------- Buffer ----------------
def gql(key, q, **v):
    r = requests.post("https://api.buffer.com", json={"query": q, "variables": v}, headers={"Authorization": f"Bearer {key}"}, timeout=90)
    try:
        j = r.json()
    except ValueError:
        j = {}
    if not r.ok or j.get("errors"):
        raise RuntimeError(f"Buffer {r.status_code}: {json.dumps(j.get('errors', ''))[:300]}")
    return j["data"]


def channels(key):
    for o in gql(key, "query{account{organizations{id name}}}")["account"]["organizations"]:
        c = gql(key, "query($i:ChannelsInput!){channels(input:$i){id service type name}}", i={"organizationId": o["id"]})["channels"]
        c = [x for x in c if x["service"] in CFG["buffer"]["services"]]
        if c:
            return o["id"], c
    return None, []


def upload(key, org, path):
    meta = ",".join(f"{k} {base64.b64encode(v.encode()).decode()}" for k, v in {"filename": path.name, "organizationId": org}.items())
    with open(path, "rb") as fh:
        r = requests.post("https://uploads.buffer.com/uploads", data=fh, timeout=900, headers={"Authorization": f"Bearer {key}", "Tus-Resumable": "1.0.0", "Content-Type": "application/offset+octet-stream", "Upload-Length": str(path.stat().st_size), "Upload-Metadata": meta})
    if r.status_code not in (200, 201):
        raise RuntimeError(f"Buffer upload {r.status_code}: {r.text[:200]}")
    return r.json()["id"]


def elsewhere(key, org, chans, row, path):
    due = dt.datetime.fromisoformat(row["publish_at"]) + dt.timedelta(minutes=CFG["buffer"]["minutes_after_facebook"])
    due = max(due, dt.datetime.now(TZ) + dt.timedelta(minutes=10)).astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    asset, done = upload(key, org, path), dict(row.get("others", {}))
    for c in chans:
        s = c["service"]
        if s in done:
            continue
        body = (text(row) + f"\n\n🌐 முழு விவரமும் link உம்: {CFG['site']}/opportunities" + promo(s) + "\n\nகுரல் AI மூலம் உருவாக்கப்பட்டது.\n#CareerGuider #SriLanka #TamilJobs #வேலைவாய்ப்பு")[:2000]
        title = f"{row['title']} | Career Guider"[:95]
        meta = {"instagram": {"instagram": {"type": "reel", "shouldShareToFeed": True}}, "youtube": {"youtube": {"title": title, "categoryId": "27", "privacy": "public", "madeForKids": False}}}.get(s)
        i = {"channelId": c["id"], "text": body, "schedulingType": "automatic", "mode": "customScheduled", "dueAt": due, "assets": [{"video": {"id": asset}}], **({"metadata": meta} if meta else {})}
        try:
            a = gql(key, "mutation($i:CreatePostInput!){createPost(input:$i){__typename ... on PostActionSuccess{post{id}} ... on MutationError{message}}}", i=i)["createPost"]
            if not a.get("post"):
                raise RuntimeError(a.get("message", a["__typename"]))
            done[s] = a["post"]["id"]
            print("scheduled", s, row["id"], due)
        except (RuntimeError, requests.RequestException) as e:
            print("::warning::", s, row["id"], str(e)[:300])
    row["others"] = done


def main():
    name, key, bad = topic(), os.environ.get("BUFFER_API_KEY", "").strip(), 0
    if "--test" in sys.argv:
        if name:
            push(name, "Career Guider: சோதனை", "🔔 இது ஒரு சோதனை. WhatsApp Share ஐ அழுத்திப் பாருங்கள்.", CFG["site"])
            print("✓ trial notification sent")
        if key:
            print("✓ Buffer:", [(c["service"], c["type"]) for c in channels(key)[1]])
        return 0
    log, now = json.loads(LOG.read_text(encoding="utf-8")), dt.datetime.now(TZ)
    fresh = [x for x in log if x.get("state") == "scheduled" and x.get("facebook_id") and x["kind"] != "story" and now - dt.timedelta(hours=3) < dt.datetime.fromisoformat(x["publish_at"]) < now + dt.timedelta(hours=60)]
    for row in fresh if name else []:
        if row.get("told") or not wanted(row):
            continue
        try:
            row["told"] = push(name, NAME.get(row["kind"], "Career Guider"), text(row), fb_link(row), dt.datetime.fromisoformat(row["publish_at"]) + dt.timedelta(minutes=3))
            print("notification", row["id"])
        except (RuntimeError, requests.RequestException) as e:
            bad += 1
            print("::warning::", row["id"], str(e)[:200])
    vids = [(x, ROOT / f"out/{x['id']}.mp4") for x in fresh if x["kind"] not in ("poster", "course")]
    vids = [(x, p) for x, p in vids if p.exists()]
    if key and vids:
        try:
            org, chans = channels(key)
            for row, p in vids:
                try:
                    elsewhere(key, org, chans, row, p)
                except (RuntimeError, requests.RequestException) as e:
                    print("::warning::", row["id"], str(e)[:300])
        except (RuntimeError, requests.RequestException) as e:
            print("::warning::", str(e)[:300])
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
