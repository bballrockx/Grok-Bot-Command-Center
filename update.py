#!/usr/bin/env python3
"""Build and embed Infinite Ops Command Center roster data.

Usage:
  python3 update.py --from-agents [--stamp]
      Rebuild status.json / status.js from /home/box/agent-data/agents
      (who exists), carrying forward last-known work/status when a bot
      still exists. New bots are marked unknown (or inactive if the
      profile says INACTIVE). Deleted bots are dropped. Then embed
      into index.html.

  python3 update.py [file.json] [--stamp]
      Embed an existing status file (default: status.json) into
      index.html and write status.js beside it.

  python3 update.py --from-agents --no-snapshot
      Same, but do not store a history snapshot (for test runs).

  Every run also writes: digest.txt, digest-weekly.txt, page/page-data.ts.txt
  (the data block for the in-app Page), and stores state/snapshots/status-*.json
  so the next run can diff "since yesterday". Settings: config.json.

  python3 update.py --from-agents --agents-dir DIR
      Use a different agents directory (for tests).

A local file:// page cannot call the box. Refresh the roster on the
box with --from-agents, then copy status.json, status.js, and
index.html to the PC (or host the folder privately so the page can
fetch status.json on open).
"""
from __future__ import annotations

import json
import re
import sys
import pathlib
from datetime import datetime, timezone, timedelta

here = pathlib.Path(__file__).resolve().parent
ET = timezone(timedelta(hours=-5))
VALID = {"active", "waiting", "idle", "blocked", "unknown", "inactive"}
DEFAULT_AGENTS = pathlib.Path("/home/box/agent-data/agents")

DEPT_ORDER = ["command", "engineering", "science", "comms", "tactical", "personnel"]

# Stable ids keyed by canonical display name (lowercased, suffix after " · " stripped).
ID_BY_NAME = {
    "grok bot": "grokbot",
    "overseer": "overseer",
    "seraphina vera": "seraphina",
    "directory": "directory",
    "mogul": "mogul",
    "printly": "printly",
    "ranker": "ranker",
    "reese": "reese",
    "reddi": "reddi",
    "stormi": "stormi",
    "guider": "guider",
    "mark": "mark",
    "furbaby social": "furbabysocial",
    "blogger": "blogger",
    "newsletterer": "newsletterer",
    "ugc creator": "ugc",
    "higgy": "higgy",
    "kaltor": "kaltor",
    "stock watch": "stockwatch",
    "furbaby cfo": "cfo",
    "sportty": "sportty",
    "recruit": "recruit",
    "sales": "sales",
    "furbaby designer": "designer",
    "furbaby support": "support",
    "bridge keeper": "bridgekeeper",
}

# Departments for known bots. New unmapped bots fall back to personnel.
DEPT_BY_ID = {
    "grokbot": "command",
    "overseer": "command",
    "seraphina": "command",
    "bridgekeeper": "command",
    "directory": "engineering",
    "mogul": "engineering",
    "printly": "engineering",
    "ranker": "engineering",
    "designer": "engineering",
    "reese": "science",
    "reddi": "science",
    "stormi": "science",
    "guider": "science",
    "mark": "comms",
    "furbabysocial": "comms",
    "blogger": "comms",
    "newsletterer": "comms",
    "ugc": "comms",
    "higgy": "comms",
    "sales": "comms",
    "kaltor": "tactical",
    "stockwatch": "tactical",
    "cfo": "tactical",
    "sportty": "tactical",
    "recruit": "personnel",
    "support": "personnel",
}

# Short roles used when a previous snapshot has none. Taken from profiles or prior roster, not invented work.
ROLE_BY_ID = {
    "grokbot": "Primary assistant: takes Derek's requests and routes them to the right bot",
    "overseer": "CEO bot: sets priorities and coordinates the other bots",
    "seraphina": "Chief of staff: coordinates across bots and protects Derek's time",
    "directory": "Builds and grows GroomerList.com",
    "mogul": "Niche directory site builder (GroomerList and StairliftTechs)",
    "printly": "Printful print-on-demand artwork and listings",
    "ranker": "SEO planner and auditor",
    "designer": "Design bot for FurBaby Designs (inactive until Derek activates)",
    "reese": "Research bot: sourced answers to any question",
    "reddi": "Reddit research assistant",
    "stormi": "Story writer (Nightward serial)",
    "guider": "Writes instructional PDF guides to sell",
    "mark": "Social media marketer and creative director for FurBaby Designs",
    "furbabysocial": "FurBaby Designs social summaries",
    "blogger": "SEO content writer",
    "newsletterer": "Runs the FurBaby Designs customer newsletter",
    "ugc": "AI UGC-style videos in Higgsfield",
    "higgy": "Higgsfield image and video creator",
    "sales": "Traffic and sales growth lead for FurBaby Designs, GroomerList, and StairliftTechs",
    "kaltor": "Trader bot (paper trading only)",
    "stockwatch": "Watches Derek's long-term tickers (report only, no trading)",
    "cfo": "Read-only finance tracker for FurBaby Designs",
    "sportty": "NBA paper-betting picks vs. Kalshi prices",
    "recruit": "Certwork (verified-trades) project",
    "support": "Customer service assistant for FurBaby Designs (inactive until Derek activates)",
}

DEFAULT_DEPARTMENTS = [
    {"id": "command", "name": "Command / Ops", "color": "#ff9c3a"},
    {"id": "engineering", "name": "Engineering", "color": "#ffcc33"},
    {"id": "science", "name": "Science / Research", "color": "#4fc3ff"},
    {"id": "comms", "name": "Communications / Marketing", "color": "#c38cff"},
    {"id": "tactical", "name": "Tactical / Finance", "color": "#ff6b8b"},
    {"id": "personnel", "name": "Personnel", "color": "#9fb4ff"},
]

DEFAULT_CAPTAIN = {"name": "Derek Dean", "title": "Captain"}

STATION_BY_ID = {"seraphina": "First Officer"}


def now_et():
    return datetime.now(ET).isoformat(timespec="seconds")


def canon_name(name: str) -> str:
    name = (name or "").strip()
    if " · " in name:
        name = name.split(" · ", 1)[0].strip()
    return name


def slug_id(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "", canon_name(name).lower())
    return s or "bot"


def first_sentence(text: str, limit: int = 140) -> str:
    text = re.sub(r"\s+", " ", (text or "").strip())
    if not text:
        return ""
    # Don't use the INACTIVE preamble as a role.
    if text.upper().startswith("INACTIVE"):
        rest = re.sub(r"^INACTIVE\s*/\s*ON HOLD:\s*", "", text, flags=re.I)
        # Prefer the "Once active, you'll be..." sentence if present.
        m = re.search(r"Once active,\s*you'll be\s+([^.]+)\.", rest, flags=re.I)
        if m:
            return m.group(1).strip().rstrip(".") + " (inactive until Derek activates)"
        return text[:limit]
    cut = re.split(r"(?<=[.!?])\s+", text, maxsplit=1)[0]
    if len(cut) > limit:
        cut = cut[: limit - 1].rstrip() + "…"
    return cut


def is_inactive_profile(desc: str) -> bool:
    return (desc or "").lstrip().upper().startswith("INACTIVE")


def load_json(path: pathlib.Path):
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def json_payload(data: dict) -> str:
    return json.dumps(data, indent=1, ensure_ascii=False).replace("</", "<\\/")


def write_status_files(data: dict, status_json: pathlib.Path, status_js: pathlib.Path):
    payload = json_payload(data)
    status_json.write_text(payload + "\n", encoding="utf-8")
    status_js.write_text("window.COMMAND_CENTER_STATUS = " + payload + ";\n", encoding="utf-8")


def embed_into_html(data: dict, html_path: pathlib.Path, tpl_path: pathlib.Path):
    payload = json_payload(data)
    base = html_path if html_path.exists() else tpl_path
    html = base.read_text(encoding="utf-8")
    pat = re.compile(r'(<script type="application/json" id="status-data">)(.*?)(</script>)', re.S)
    if not pat.search(html):
        # If we're embedding into an older built file but the template was
        # updated, rebuild from the template first.
        if tpl_path.exists() and base != tpl_path:
            html = tpl_path.read_text(encoding="utf-8")
        if not pat.search(html):
            sys.exit("Could not find the status-data block in " + str(base))
    html = pat.sub(lambda m: m.group(1) + "\n" + payload + "\n" + m.group(3), html, count=1)
    html_path.write_text(html, encoding="utf-8")


def validate(data: dict):
    for b in data.get("bots", []):
        if b.get("status") not in VALID:
            sys.exit(
                f"Bot {b.get('name')!r} has invalid status {b.get('status')!r}; "
                f"use one of {sorted(VALID)}"
            )


def previous_index(prev: dict | None):
    by_id, by_name, order = {}, {}, {}
    if not prev:
        return by_id, by_name, order
    for i, b in enumerate(prev.get("bots") or []):
        if b.get("id"):
            by_id[b["id"]] = b
            order[b["id"]] = i
        if b.get("name"):
            by_name[canon_name(b["name"]).lower()] = b
    return by_id, by_name, order


def build_from_agents(agents_dir: pathlib.Path, prev: dict | None, stamp: bool) -> dict:
    if not agents_dir.is_dir():
        sys.exit(f"Agents directory not found: {agents_dir}")

    prev_by_id, prev_by_name, prev_order = previous_index(prev)
    generated = now_et() if stamp or True else (prev or {}).get("generatedAt")
    # Always stamp a roster rebuild so the "Status as of" time reflects the scan.
    generated = now_et()

    bots = []
    for d in sorted(p for p in agents_dir.iterdir() if p.is_dir()):
        profile_path = d / "profile.json"
        if not profile_path.exists():
            continue
        try:
            profile = json.loads(profile_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            sys.exit(f"Invalid profile.json in {d}: {e}")

        raw_name = (profile.get("name") or "").strip()
        if not raw_name:
            continue
        display = canon_name(raw_name)
        key = display.lower()
        bot_id = ID_BY_NAME.get(key) or slug_id(display)
        prev_b = prev_by_id.get(bot_id) or prev_by_name.get(key)
        desc = profile.get("description") or ""

        dept = None
        if prev_b and prev_b.get("dept"):
            dept = prev_b["dept"]
        dept = DEPT_BY_ID.get(bot_id, dept or "personnel")

        role = None
        if prev_b and prev_b.get("role"):
            role = prev_b["role"]
        if not role:
            role = ROLE_BY_ID.get(bot_id) or first_sentence(desc) or None

        station = (prev_b or {}).get("station") or STATION_BY_ID.get(bot_id)

        if is_inactive_profile(desc):
            bot = {
                "id": bot_id,
                "name": display,
                "dept": dept,
                "role": role,
                "status": "inactive",
                "work": "Inactive / on hold until Derek explicitly activates this bot.",
                "waitingOn": "Explicit activation in this bot's own chat.",
                "lastUpdated": None,  # inactive bots file no reports; never show them as "just updated"
                "verified": True,
                "source": "Bot profile on the box (marked INACTIVE / ON HOLD)",
            }
        elif prev_b and prev_b.get("status") in VALID and prev_b.get("status") not in {"unknown"}:
            # Carry forward last-known work/status. Do not invent a newer status.
            bot = {
                "id": bot_id,
                "name": display,
                "dept": dept,
                "role": role,
                "status": prev_b["status"],
                "work": prev_b.get("work"),
                "waitingOn": prev_b.get("waitingOn"),
                "lastUpdated": prev_b.get("lastUpdated"),
                "verified": prev_b.get("verified", False),
                "source": (
                    "Last known: " + prev_b["source"]
                    if prev_b.get("source") and not str(prev_b.get("source")).lower().startswith("last known")
                    else (prev_b.get("source") or "Last known status from previous roster snapshot")
                ),
            }
        else:
            bot = {
                "id": bot_id,
                "name": display,
                "dept": dept,
                "role": role,
                "status": "unknown",
                "work": None,
                "waitingOn": None,
                "lastUpdated": None,
                "verified": False,
                "source": "Roster from box agent profiles; status not yet reported.",
            }

        if station:
            bot["station"] = station
        # Keep agent folder id for debugging / future refresh.
        bot["agentId"] = d.name
        bots.append(bot)

    def sort_key(b):
        dept_i = DEPT_ORDER.index(b["dept"]) if b.get("dept") in DEPT_ORDER else len(DEPT_ORDER)
        prev_i = prev_order.get(b["id"], 10_000)
        return (dept_i, prev_i, b.get("name") or "")

    bots.sort(key=sort_key)

    data = {
        "generatedAt": generated,
        "captain": (prev or {}).get("captain") or DEFAULT_CAPTAIN,
        "departments": (prev or {}).get("departments") or DEFAULT_DEPARTMENTS,
        "source": {
            "agentsDir": str(agents_dir),
            "note": (
                "Roster membership comes from agent profile.json files on the box. "
                "Statuses are last-known from the previous snapshot, unknown if never reported, "
                "or inactive when the profile is marked INACTIVE / ON HOLD. "
                "A file:// page cannot call the box; recopy status.json/status.js or host the page to refresh."
            ),
        },
        "bots": bots,
    }
    return data


def main():
    argv = sys.argv[1:]
    flags = {a for a in argv if a.startswith("--") and a != "--agents-dir"}
    args = [a for a in argv if not a.startswith("--")]
    # pull --agents-dir VALUE
    agents_dir = DEFAULT_AGENTS
    if "--agents-dir" in argv:
        i = argv.index("--agents-dir")
        if i + 1 >= len(argv):
            sys.exit("--agents-dir requires a path")
        agents_dir = pathlib.Path(argv[i + 1])
        # if the value was also collected as a positional, drop it
        val = argv[i + 1]
        if val in args:
            args.remove(val)

    stamp = "--stamp" in flags
    from_agents = "--from-agents" in flags
    unknown_flags = flags - {"--stamp", "--from-agents", "--no-snapshot"}
    if unknown_flags:
        sys.exit("Unknown flag(s): " + ", ".join(sorted(unknown_flags)))

    html_path = here / "index.html"
    tpl_path = here / "src" / "template.html"
    status_json = here / "status.json"
    status_js = here / "status.js"

    prev = load_json(status_json)

    if from_agents:
        data = build_from_agents(agents_dir, prev, stamp)
        src_name = f"agents in {agents_dir}"
    else:
        src = pathlib.Path(args[0]) if args else status_json
        if not src.exists():
            sys.exit(f"Status file not found: {src}")
        data = json.loads(src.read_text(encoding="utf-8"))
        if stamp:
            data["generatedAt"] = now_et()
        src_name = src.name

    validate(data)
    import enrich
    enrich.enrich(data, agents_dir)
    snap = None
    if "--no-snapshot" not in flags:
        snap = enrich.write_outputs(data)
    else:
        (here / "page").mkdir(exist_ok=True)
        (here / "page" / "page-data.ts.txt").write_text(enrich.page_data_block(data), encoding="utf-8")
        (here / "digest.txt").write_text(enrich.digest_text(data, False), encoding="utf-8")
        (here / "digest-weekly.txt").write_text(enrich.digest_text(data, True), encoding="utf-8")
    write_status_files(data, status_json, status_js)
    # Always rebuild index.html from the current template so chrome/JS
    # changes ship with the same roster. Then embed the payload.
    if tpl_path.exists():
        html_path.write_text(tpl_path.read_text(encoding="utf-8"), encoding="utf-8")
    embed_into_html(data, html_path, tpl_path)
    if snap:
        print(f"Stored snapshot state/snapshots/{snap}")
    print(f"Wrote {len(data.get('bots', []))} bots from {src_name} to {status_json.name}, {status_js.name}, and {html_path.name}")


if __name__ == "__main__":
    main()
