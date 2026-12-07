"""Enrichment for the Command Center snapshot.

Adds, from real data only:
  * business grouping, pins, per-bot freshness (stale labels), waiting age
  * the Needs-you inbox (oldest first) with suggested loop-in notes
  * routines: real automation files on the box (last run, schedule) plus
    routines the bots themselves reported in their status text (marked as such)
  * a "since yesterday" changelog diffed against a stored snapshot
  * digest-friendly text for Bridge Keeper (daily + weekly)

Nothing here invents a status. Anything not readable is marked unknown.
"""
from __future__ import annotations

import json
import pathlib
import re
import shutil
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
HERE = pathlib.Path(__file__).resolve().parent
STATE = HERE / "state"
SNAPS = STATE / "snapshots"
DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


# ---------------------------------------------------------------- helpers
def parse_iso(s):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return None


def fmt_et(dt, with_year=False):
    if not dt:
        return "unknown"
    dt = dt.astimezone(ET)
    h = dt.hour % 12 or 12
    ap = "AM" if dt.hour < 12 else "PM"
    base = f"{dt.strftime('%b')} {dt.day}"
    if with_year:
        base += f", {dt.year}"
    return f"{base}, {h}:{dt.minute:02d} {ap}"


def age_label(days):
    if days is None:
        return "age unknown"
    if days < 1 / 24:
        return "just now"
    if days < 1:
        return f"{round(days * 24)} h ago"
    return f"{round(days)} d ago"


def has_ask(text):
    t = (text or "").strip().lower()
    return bool(t) and not t.startswith("nothing reported") and not t.startswith("nothing right now")


def mention(names):
    ns = ["@" + n for n in names]
    if len(ns) <= 1:
        return "".join(ns)
    if len(ns) == 2:
        return ns[0] + " and " + ns[1]
    return ", ".join(ns[:-1]) + ", and " + ns[-1]


# ---------------------------------------------------------------- cron
def _h12(h, m):
    return f"{h % 12 or 12}:{m:02d} {'AM' if h < 12 else 'PM'}"


def cron_info(expr):
    """Return (human text, expected max gap in hours)."""
    f = (expr or "").split()
    if len(f) != 5:
        return f"cron {expr}", 24.0
    mi, hr, dom, mon, dow = f
    days = ""
    gap = 24.0
    if dom == "*" and mon == "*":
        if dow == "*":
            days = "Daily"
        elif dow == "1-5":
            days, gap = "Weekdays", 72.0
        elif re.fullmatch(r"\d", dow):
            days, gap = "Weekly on " + DOW[int(dow) % 7], 168.0
        else:
            days = f"Days {dow}"
    else:
        return f"cron {expr}", 24.0 * 31
    if mi.isdigit() and hr == "*":
        return f"{days}, hourly at :{int(mi):02d}" if days != "Daily" else f"Hourly at :{int(mi):02d}", (1.0 if days == "Daily" else gap)
    if mi.isdigit() and re.fullmatch(r"[\d,]+", hr):
        hrs = [int(x) for x in hr.split(",")]
        times = ", ".join(_h12(h, int(mi)) for h in hrs)
        return f"{days} at {times}", gap
    return f"cron {expr}", gap


# ---------------------------------------------------------------- routines

def is_retired_routine(cfg, bot_id, name, folder=""):
    """Skip retired or paused automations so stale box copies are not shown as stalled."""
    name_l = (name or "").strip().lower()
    folder_l = (folder or "").strip().lower()
    bot_l = (bot_id or "").strip().lower()
    for item in (cfg or {}).get("retiredRoutines") or []:
        if isinstance(item, str):
            key = item.strip().lower()
            if key and key in {name_l, folder_l}:
                return True
            continue
        if not isinstance(item, dict):
            continue
        item_bot = (item.get("bot") or "").strip().lower()
        if item_bot and item_bot != bot_l:
            continue
        item_name = (item.get("name") or "").strip().lower()
        item_folder = (item.get("folder") or "").strip().lower()
        if item_name and item_name == name_l:
            return True
        if item_folder and item_folder == folder_l:
            return True
    return False


def read_box_routines(agents_dir: pathlib.Path, bots, now: datetime, cfg=None):
    by_agent = {b.get("agentId"): b for b in bots if b.get("agentId")}
    out = []
    for adir in sorted(p for p in agents_dir.iterdir() if p.is_dir()) if agents_dir.is_dir() else []:
        bot = by_agent.get(adir.name)
        autos = adir / "automations"
        if not bot or not autos.is_dir():
            continue
        for ad in sorted(p for p in autos.iterdir() if p.is_dir()):
            af = ad / "automation.json"
            if not af.exists():
                continue
            try:
                a = json.loads(af.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                continue
            cron = a.get("schedule") or (((a.get("triggerPresentation") or {}).get("trigger") or {}).get("schedule"))
            human, gap = cron_info(cron) if cron else ("No schedule recorded", 24.0)
            runs = []
            rf = ad / "runs.json"
            if rf.exists():
                try:
                    runs = json.loads(rf.read_text(encoding="utf-8"))
                except json.JSONDecodeError:
                    runs = []
            last_ms = a.get("lastRunAt")
            if runs:
                last_ms = max([last_ms or 0] + [r.get("startedAt", 0) for r in runs]) or last_ms
            last = datetime.fromtimestamp(last_ms / 1000, ET) if last_ms else None
            age_d = (now - last).total_seconds() / 86400 if last else None
            enabled = bool(a.get("enabled", True))
            if not enabled:
                health = "disabled"
            elif last is None:
                health = "never-run"
            elif age_d * 24 > 2 * gap + 6:
                health = "stalled"
            else:
                health = "ok"
            name = a.get("name") or ad.name
            if is_retired_routine(cfg or {}, bot["id"], name, ad.name):
                continue
            ok = sum(1 for r in runs if r.get("status") == "ok")
            out.append({
                "botId": bot["id"], "bot": bot["name"], "name": name,
                "schedule": human, "cron": cron, "enabled": enabled,
                "lastRun": last.isoformat(timespec="seconds") if last else None,
                "lastRunLabel": fmt_et(last, True) if last else "never / unknown",
                "ageDays": round(age_d, 1) if age_d is not None else None,
                "runsLogged": len(runs), "okRuns": ok,
                "health": health, "verified": True,
                "source": "Automation file on the box",
            })
    return out


def reported_routines(cfg, bots_by_id):
    out = []
    for r in cfg.get("reportedRoutines", []):
        b = bots_by_id.get(r["bot"])
        if not b:
            continue
        out.append({
            "botId": b["id"], "bot": b["name"], "name": r["name"], "schedule": r["schedule"],
            "cron": None, "enabled": None, "lastRun": None, "lastRunLabel": "unknown (not readable from the box)",
            "ageDays": None, "runsLogged": None, "okRuns": None, "health": "unverified",
            "verified": False, "source": "Reported by the bot: " + r["source"],
        })
    return out


# ---------------------------------------------------------------- diff
def pick_baseline(now: datetime, min_hours: float):
    snaps = []
    if SNAPS.is_dir():
        for p in sorted(SNAPS.glob("status-*.json")):
            try:
                d = json.loads(p.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                continue
            g = parse_iso(d.get("generatedAt"))
            if g:
                snaps.append((g, d, p.name))
    snaps.sort(key=lambda x: x[0])
    older = [s for s in snaps if (now - s[0]).total_seconds() >= min_hours * 3600]
    if older:
        return older[-1]  # newest snapshot that is at least min_hours old
    return snaps[0] if snaps else None  # fallback: oldest we have (labelled honestly)


def asks_of(b):
    return b.get("waitingOn") if has_ask(b.get("waitingOn")) and b.get("status") != "inactive" else None


def diff_snapshots(base, cur, routines_now):
    items = []
    bb = {b["id"]: b for b in base.get("bots", [])}
    cb = {b["id"]: b for b in cur.get("bots", [])}
    for i, b in cb.items():
        if i not in bb:
            items.append({"kind": "added", "botId": i, "bot": b["name"], "text": f"{b['name']} joined the roster ({b.get('status')})."})
    for i, b in bb.items():
        if i not in cb:
            items.append({"kind": "removed", "botId": i, "bot": b["name"], "text": f"{b['name']} is no longer on the roster."})
    for i, b in cb.items():
        o = bb.get(i)
        if not o:
            continue
        if o.get("status") != b.get("status"):
            items.append({"kind": "status", "botId": i, "bot": b["name"], "text": f"{b['name']}: {o.get('status')} → {b.get('status')}."})
        oa, na = asks_of(o), asks_of(b)
        if na and na != oa:
            items.append({"kind": "ask-new", "botId": i, "bot": b["name"], "text": f"New or changed ask from {b['name']}: {na}"})
        elif oa and not na:
            items.append({"kind": "ask-cleared", "botId": i, "bot": b["name"], "text": f"{b['name']} no longer lists an ask (was: {oa})"})
        if o.get("lastUpdated") != b.get("lastUpdated") and b.get("lastUpdated") and b.get("status") != "inactive":
            items.append({"kind": "report", "botId": i, "bot": b["name"], "text": f"{b['name']} filed a newer status report."})
        elif o.get("work") != b.get("work") and b.get("status") != "inactive":
            items.append({"kind": "work", "botId": i, "bot": b["name"], "text": f"{b['name']}'s current-work line changed."})
    old_routines = {(r.get("botId"), r.get("name")): r for r in base.get("routines", [])}
    for r in routines_now:
        o = old_routines.get((r["botId"], r["name"]))
        if o is None and base.get("routines") is not None:
            items.append({"kind": "routine", "botId": r["botId"], "bot": r["bot"], "text": f"New routine listed for {r['bot']}: {r['name']} ({r['schedule']})."})
        elif o and o.get("health") != r["health"]:
            items.append({"kind": "routine", "botId": r["botId"], "bot": r["bot"], "text": f"{r['bot']}'s routine \"{r['name']}\" is now {r['health']} (was {o.get('health')})."})
    return items


def make_changelog(cur, routines_now, now, min_hours):
    base = pick_baseline(now, min_hours)
    if not base:
        return {"available": False, "note": "No earlier snapshot is stored yet, so there is nothing to compare. The next refresh will show changes."}
    g, data, fname = base
    hours = round((now - g).total_seconds() / 3600, 1)
    items = diff_snapshots(data, cur, routines_now)
    reports = [i for i in items if i["kind"] == "report"]
    others = [i for i in items if i["kind"] != "report"]
    # Collapse the many "filed a newer report" lines into one summary line.
    summary_items = others[:]
    if reports:
        names = ", ".join(i["bot"] for i in reports)
        summary_items.append({"kind": "report", "botId": None, "bot": None, "text": f"{len(reports)} bot(s) filed newer status reports: {names}."})
    fallback = hours < min_hours
    return {
        "available": True,
        "since": g.isoformat(timespec="seconds"),
        "sinceLabel": fmt_et(g, True) + " ET",
        "hoursBack": hours,
        "baselineFile": fname,
        "note": ("Only snapshots from the last %.0f h exist, so this compares against the oldest one stored." % hours) if fallback else None,
        "counts": {k: sum(1 for i in items if i["kind"] == k) for k in ["added", "removed", "status", "ask-new", "ask-cleared", "report", "work", "routine"]},
        "items": summary_items,
    }


# ---------------------------------------------------------------- main enrich
def enrich(data: dict, agents_dir: pathlib.Path):
    cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8")) if (HERE / "config.json").exists() else {}
    now = parse_iso(data.get("generatedAt")) or datetime.now(ET)
    stale_after = float(cfg.get("staleAfterDays", 7))
    biz_list = cfg.get("businesses") or []
    biz_map = cfg.get("businessByBot") or {}
    pins = [p for p in cfg.get("pins", []) if any(b["id"] == p for b in data["bots"])]
    loop_cfg = cfg.get("loopIn") or {}
    clusters = cfg.get("askClusters") or []
    biz_name = {b["id"]: b["name"] for b in biz_list}
    by_id = {b["id"]: b for b in data["bots"]}

    for b in data["bots"]:
        bid = biz_map.get(b["id"], "other")
        b["business"] = bid
        b["businessName"] = biz_name.get(bid, bid)
        b["pinned"] = b["id"] in pins
        lu = parse_iso(b.get("lastUpdated"))
        if b.get("status") == "inactive":
            b["ageDays"], b["stale"] = None, False
            b["freshness"] = "Inactive per profile; no status reports expected"
        elif lu:
            d = max((now - lu).total_seconds() / 86400, 0)
            b["ageDays"] = round(d, 1)
            b["stale"] = d > stale_after
            b["freshness"] = ("Last known, " if b["stale"] else "Reported ") + age_label(d)
        else:
            b["ageDays"], b["stale"] = None, False
            b["freshness"] = "Never reported"
        ask = asks_of(b)
        b["needsYou"] = bool(ask)
        b["waitingAgeDays"] = b["ageDays"] if ask else None
        b["askCluster"] = None
        if ask:
            for c in clusters:
                if re.search(c["pattern"], ask, re.I):
                    b["askCluster"] = c["id"]
        names = [by_id[i]["name"] for i in loop_cfg.get(b["id"], []) if i in by_id]
        b["loopIn"] = [i for i in loop_cfg.get(b["id"], []) if i in by_id]
        if ask and names:
            b["loopInNote"] = f'Loop in {mention(names)} on this open item — {b["name"]} is waiting on me for: "{ask}" Each of you, say what you need from me, then send me one combined recommendation. Nothing goes out or gets changed until I approve.'
        elif ask:
            b["loopInNote"] = f'Loop in the other bots that touch this on this open item — {b["name"]} is waiting on me for: "{ask}" Each of you, say what you need from me, then send me one combined recommendation. Nothing goes out or gets changed until I approve.'
        else:
            b["loopInNote"] = None

    # inbox (oldest first; unknown age last)
    inbox = [b for b in data["bots"] if b["needsYou"]]
    inbox.sort(key=lambda b: (b["ageDays"] is None, -(b["ageDays"] or 0), b["name"]))
    data["inbox"] = [b["id"] for b in inbox]
    cl = []
    for c in clusters:
        ids = [b["id"] for b in inbox if b.get("askCluster") == c["id"]]
        if len(ids) > 1:
            cl.append({"id": c["id"], "label": c["label"], "botIds": ids, "bots": [by_id[i]["name"] for i in ids]})
    data["askClusters"] = cl

    # config echoes for the UIs
    data["businesses"] = biz_list
    data["pins"] = pins
    data["staleAfterDays"] = stale_after

    # routines
    routines = read_box_routines(agents_dir, data["bots"], now, cfg) + reported_routines(cfg, by_id)
    notes = cfg.get("routineNotes") or {}
    noted = set()
    for r in routines:
        if r["botId"] in notes and r["health"] in ("stalled", "ok", "never-run") and r["botId"] not in noted:
            r["note"] = notes[r["botId"]]
            noted.add(r["botId"])
    order = {"stalled": 0, "never-run": 1, "disabled": 2, "unverified": 3, "ok": 4}
    routines.sort(key=lambda r: (order.get(r["health"], 9), r["bot"], r["name"]))
    data["routines"] = routines
    with_rt = {r["botId"] for r in routines}
    data["routinesNoData"] = [b["name"] for b in data["bots"] if b["id"] not in with_rt and b.get("status") != "inactive"]
    data["routinesNote"] = (
        "Only routines saved as files on the box have a real last-run time. "
        "Other bots' routines can't be read from here, so they show as unknown, not as none."
    )

    # changelog + summary
    data["changelog"] = make_changelog(data, routines, now, 18)
    weekly = make_changelog(data, routines, now, 6 * 24)
    data["changelogWeekly"] = weekly
    st = {}
    for b in data["bots"]:
        st[b["status"]] = st.get(b["status"], 0) + 1
    oldest = inbox[0] if inbox else None
    data["summary"] = {
        "bots": len(data["bots"]), "byStatus": st, "needsYou": len(inbox),
        "stale": sum(1 for b in data["bots"] if b["stale"]),
        "stalledRoutines": sum(1 for r in routines if r["health"] == "stalled"),
        "oldestAsk": ({"bot": oldest["name"], "ageDays": oldest["ageDays"]} if oldest else None),
    }
    return data


# ---------------------------------------------------------------- snapshots
def save_snapshot(data):
    SNAPS.mkdir(parents=True, exist_ok=True)
    g = parse_iso(data["generatedAt"]) or datetime.now(ET)
    name = f"status-{g.strftime('%Y%m%d-%H%M%S')}.json"
    existing = sorted(SNAPS.glob("status-*.json"))
    # Throttle: if the newest snapshot is under 1 h old, replace it instead of piling up test runs.
    if existing:
        last = parse_iso(json.loads(existing[-1].read_text(encoding="utf-8")).get("generatedAt"))
        if last and 0 <= (g - last).total_seconds() < 3600:
            existing[-1].unlink()
    (SNAPS / name).write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for old in sorted(SNAPS.glob("status-*.json"))[:-40]:
        old.unlink()
    return name


# ---------------------------------------------------------------- digests
def _ask_line(b):
    return f"- {b['name']} ({'waiting ' + age_label(b['ageDays']).replace(' ago', '') + '+' if b['ageDays'] is not None else 'age unknown'}): {b['waitingOn']}"


def digest_text(data, weekly=False):
    by_id = {b["id"]: b for b in data["bots"]}
    s = data["summary"]
    ch = data["changelogWeekly"] if weekly else data["changelog"]
    lines = []
    lines.append(("WEEKLY" if weekly else "DAILY") + f" DIGEST · Infinite Ops Command Center · snapshot {fmt_et(parse_iso(data['generatedAt']), True)} ET")
    bs = ", ".join(f"{v} {k}" for k, v in sorted(s["byStatus"].items()))
    lines.append(f"Roster: {s['bots']} bots ({bs}).")
    lines.append(f"Needs Derek: {s['needsYou']} item(s), oldest first:")
    for i in data["inbox"]:
        lines.append(_ask_line(by_id[i]))
    for c in data["askClusters"]:
        lines.append(f"  (Shared ask: {c['label']} — {len(c['botIds'])} bots: {', '.join(c['bots'])})")
    lines.append(f"Stale last-known statuses (> {data['staleAfterDays']:.0f} days, or never reported): " +
                 (", ".join(f"{b['name']} ({b['freshness'].replace('Last known, ', '')})" for b in data['bots'] if b['stale']) or "none") +
                 "; never reported: " + (", ".join(b['name'] for b in data['bots'] if b['freshness'] == 'Never reported') or "none") + ".")
    sr = [r for r in data["routines"] if r["health"] == "stalled"]
    lines.append("Stalled routines: " + ("; ".join(f"{r['bot']} · {r['name']} (last run {r['lastRunLabel']})" for r in sr) or "none") + ".")
    lines.append(f"Routines with no readable data: {len(data['routinesNoData'])} bot(s) — unknown, not 'none'.")
    if ch.get("available"):
        lines.append(f"Changes since {ch['sinceLabel']}" + (f" ({ch['note']})" if ch.get("note") else "") + ":")
        if ch["items"]:
            lines += [f"- {i['text']}" for i in ch["items"]]
        else:
            lines.append("- No roster, status, or ask changes.")
    else:
        lines.append(ch.get("note", "No change data."))
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- Page data block
def _js(v):
    return json.dumps(v, ensure_ascii=False)


def page_data_block(data):
    g = parse_iso(data["generatedAt"])
    depts = [{"id": d["id"], "name": d["name"]} for d in data["departments"]]
    biz = [{"id": b["id"], "name": b["name"]} for b in data["businesses"]]
    L = []
    L.append("// BEGIN DATA — generated by update.py; Bridge Keeper replaces everything between BEGIN DATA and END DATA")
    L.append(f"const AS_OF = {_js(fmt_et(g, True) + ' ET')};")
    L.append(f"const STALE_AFTER = {int(data['staleAfterDays'])};")
    L.append(f"const PINS: string[] = {_js(data['pins'])};")
    L.append(f"const DEPTS: Group[] = {_js(depts)};")
    L.append(f"const BIZ: Group[] = {_js(biz)};")
    L.append("const BOTS: Bot[] = [")
    for b in data["bots"]:
        o = {
            "id": b["id"], "name": b["name"], "agent": b.get("agentId"), "dept": b["dept"], "biz": b["business"],
            "st": b["status"], "role": b.get("role"), "work": b.get("work"), "ask": asks_of(b),
            "upd": fmt_et(parse_iso(b.get("lastUpdated"))) if b.get("lastUpdated") else None,
            "age": b["ageDays"], "stale": b["stale"], "fresh": b["freshness"], "loop": b["loopIn"],
        }
        L.append("  " + _js(o) + ",")
    L.append("];")
    L.append(f"const INBOX: string[] = {_js(data['inbox'])};")
    L.append(f"const CLUSTERS: Cluster[] = {_js([{'label': c['label'], 'bots': c['bots']} for c in data['askClusters']])};")
    L.append("const ROUTINES: Routine[] = [")
    for r in data["routines"]:
        o = {"bot": r["bot"], "name": r["name"], "sched": r["schedule"], "health": r["health"], "last": r["lastRunLabel"],
             "age": r["ageDays"], "runs": r["runsLogged"], "src": r["source"], "note": r.get("note")}
        L.append("  " + _js(o) + ",")
    L.append("];")
    L.append(f"const NO_ROUTINE_DATA: string[] = {_js(data['routinesNoData'])};")
    ch = data["changelog"]
    chp = {"ok": ch.get("available", False), "since": ch.get("sinceLabel"), "note": ch.get("note") or (ch.get("note") if not ch.get("available") else None),
           "items": [{"kind": i["kind"], "text": i["text"]} for i in ch.get("items", [])]}
    L.append(f"const CHANGES: Changes = {_js(chp)};")
    L.append("// END DATA")
    return "\n".join(L) + "\n"


def write_outputs(data):
    snap = save_snapshot(data)
    (HERE / "digest.txt").write_text(digest_text(data, False), encoding="utf-8")
    (HERE / "digest-weekly.txt").write_text(digest_text(data, True), encoding="utf-8")
    (HERE / "page").mkdir(exist_ok=True)
    (HERE / "page" / "page-data.ts.txt").write_text(page_data_block(data), encoding="utf-8")
    return snap
