"""Tells the owner what happened, without Claude: one comment a day on the issue "Career Guider daily report" (GitHub sends it by e-mail)."""
import datetime as dt
import json
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO, TITLE = os.environ["GITHUB_REPOSITORY"], "Career Guider daily report"
RUN = f"https://github.com/{REPO}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
NAME = {"closing": "நாளையோடு முடிபவை", "job": "வேலைவாய்ப்பு", "education": "கல்வி", "opportunity": "வாய்ப்புகள்", "poster": "போஸ்டர்கள்", "map": "Career Map", "story": "Story", "course": "திறன் பாடநெறிகள்"}


def gh(*a):
    return json.loads(subprocess.run(["gh", "api", *a], check=True, capture_output=True, text=True).stdout or "{}")


def rd(p, d):
    try:
        return json.loads((ROOT / p).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return d


def main():
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=5.5)).date().isoformat()
    log = [x for x in rd("career/log.json", []) if x.get("id", "").startswith((f"auto-{today}", f"map-{today}"))]
    done = {x["id"]: x for x in log if x["state"] == "scheduled"}
    new = {x["id"] for x in (rd("out/report.json", []) + rd("out/posters.json", []) + rd("out/stories.json", []) + rd("out/courses.json", []))}
    wait = [x for x in (rd("out/report.json", []) + rd("out/posters.json", []) + rd("out/stories.json", []) + rd("out/courses.json", [])) if x["id"] not in {y["id"] for y in done.values()}]
    notes, lines = rd("out/notes.json", []), []
    for x in done.values():
        un = sum(e["status"] != "official" for e in x.get("entries", []))
        lines.append(f"- ✅ **{NAME[x['kind']]}** {x['publish_at'][11:16]}: " + "; ".join(e["name"] for e in x.get("entries", [])) + (f" ({un} உறுதிப்படுத்தப்படாதவை)" if un else ""))
    lines += [f"- ❌ **{NAME.get(x['kind'], x['kind'])}**: {x.get('why', '')[:300]}" for x in wait]
    lines += [f"- ➖ {n}" for n in notes]
    broken = os.environ.get("JOB_STATUS") != "success"
    if not new and not broken:
        return
    if broken and not wait:
        lines.append("- ❌ ஓட்டம் பாதியில் நின்றது. கீழுள்ள link இல் பாருங்கள்.")
    body = f"### {today}\n" + "\n".join(lines) + f"\n\n[Scheduled posts](https://business.facebook.com/latest/posts/scheduled_posts?asset_id=1550547391475469) · [Run]({RUN})\n\n@{REPO.split('/')[0]}"
    found = [i for i in gh(f"repos/{REPO}/issues?state=open&per_page=50") if i["title"] == TITLE]
    n = found[0]["number"] if found else gh("-X", "POST", f"repos/{REPO}/issues", "-f", f"title={TITLE}", "-f", "body=தினசரி வீடியோக்களின் அறிக்கை இங்கே வரும்.")["number"]
    gh("-X", "POST", f"repos/{REPO}/issues/{n}/comments", "-f", f"body={body}")


if __name__ == "__main__":
    main()
