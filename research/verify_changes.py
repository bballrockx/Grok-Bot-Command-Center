#!/usr/bin/env python3
"""Screenshot and roster-change verification for the Command Center."""
import asyncio, json, shutil
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path("/workspace/command-center")
OUT = ROOT / "screenshots-verify"
URL = "http://127.0.0.1:8765/index.html?shot=1"
STATUS = ROOT / "status.json"
STATUS_JS = ROOT / "status.js"
CHROME = "/usr/bin/google-chrome"
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

LOGS = []

def write_status(data):
    payload = json.dumps(data, indent=1, ensure_ascii=False).replace("</", "<\\/")
    STATUS.write_text(payload + "\n", encoding="utf-8")
    STATUS_JS.write_text("window.COMMAND_CENTER_STATUS = " + payload + ";\n", encoding="utf-8")

async def shot(browser, name, vp, after=None, wait=5500):
    ctx = await browser.new_context(viewport=vp, device_scale_factor=1)
    pg = await ctx.new_page()
    pg.on("console", lambda m: LOGS.append(f"[{name}] {m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: LOGS.append(f"[{name}] PAGEERROR: {e}"))
    await pg.goto(URL, wait_until="domcontentloaded")
    await pg.wait_for_function("window.__bridgeReady===true", timeout=60000)
    await pg.wait_for_timeout(wait)
    if after:
        await after(pg)
    info = await pg.evaluate("""() => {
      const t = document.getElementById('ticker');
      const top = document.getElementById('hud-top');
      const bar = document.getElementById('topbar');
      const tr = t.getBoundingClientRect();
      const hr = top.getBoundingClientRect();
      const br = bar.getBoundingClientRect();
      return {
        ticker: {top: tr.top, bottom: tr.bottom, height: tr.height, left: tr.left, right: tr.right, text: t.innerText.slice(0,80)},
        hudTop: {top: hr.top, bottom: hr.bottom, height: hr.height},
        topbar: {top: br.top, bottom: br.bottom, height: br.height},
        viewport: {w: innerWidth, h: innerHeight},
        stations: window.__bridge.stations,
        botIds: window.__bridge.botIds,
        botNames: window.__bridge.botNames,
        tickerIsFirstInHud: top.firstElementChild && top.firstElementChild.id === 'ticker',
        cond: (document.getElementById('condv')||{}).textContent
      };
    }""")
    path = OUT / f"{name}.png"
    await pg.screenshot(path=str(path))
    await ctx.close()
    return info, path

def summarize(label, info):
    t = info["ticker"]
    print(f"\n=== {label} ===")
    print(f"  viewport {info['viewport']}  stations={info['stations']}  cond={info['cond']!r}")
    print(f"  ticker top={t['top']:.1f} bottom={t['bottom']:.1f} h={t['height']:.1f} firstInHud={info['tickerIsFirstInHud']}")
    print(f"  hud-top h={info['hudTop']['height']:.1f}  topbar top={info['topbar']['top']:.1f}")
    print(f"  bots ({len(info['botNames'])}): {', '.join(info['botNames'])}")
    return t["top"] <= 1 and info["tickerIsFirstInHud"] and info["topbar"]["top"] >= t["bottom"] - 1

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    orig_json = STATUS.read_text(encoding="utf-8")
    orig_js = STATUS_JS.read_text(encoding="utf-8")
    results = {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=ARGS)

            info, path = await shot(b, "01-desktop-1440x900", {"width": 1440, "height": 900})
            ok = summarize("01-desktop-1440x900 " + str(path), info)
            results["desktop1440"] = {"ok_feed_top": ok, "stations": info["stations"], "names": info["botNames"]}

            info2, path2 = await shot(b, "02-medium-1100x700", {"width": 1100, "height": 700})
            ok2 = summarize("02-medium-1100x700 " + str(path2), info2)
            results["medium1100"] = {"ok_feed_top": ok2, "stations": info2["stations"]}

            info3, path3 = await shot(b, "03-small-900x640", {"width": 900, "height": 640})
            ok3 = summarize("03-small-900x640 " + str(path3), info3)
            results["small900"] = {"ok_feed_top": ok3, "stations": info3["stations"]}

            # Add a bot
            data = json.loads(orig_json)
            data["bots"].append({
                "id": "testbot",
                "name": "Test Bot",
                "dept": "personnel",
                "role": "Verification only",
                "status": "unknown",
                "work": None,
                "waitingOn": None,
                "lastUpdated": None,
                "verified": False,
                "source": "Temporary verification bot; not a real teammate."
            })
            write_status(data)
            info_add, path_add = await shot(b, "04-added-testbot-1440", {"width": 1440, "height": 900})
            summarize("04-added-testbot-1440 " + str(path_add), info_add)
            results["added"] = {
                "stations": info_add["stations"],
                "has_testbot": "testbot" in info_add["botIds"],
                "names": info_add["botNames"],
            }

            # Remove Sales + Test Bot to prove deletion (restore later)
            data2 = json.loads(orig_json)
            before = [b["id"] for b in data2["bots"]]
            data2["bots"] = [b for b in data2["bots"] if b["id"] != "sales"]
            write_status(data2)
            info_rm, path_rm = await shot(b, "05-removed-sales-1440", {"width": 1440, "height": 900})
            summarize("05-removed-sales-1440 " + str(path_rm), info_rm)
            results["removed"] = {
                "stations": info_rm["stations"],
                "has_sales": "sales" in info_rm["botIds"],
                "has_testbot": "testbot" in info_rm["botIds"],
                "names": info_rm["botNames"],
                "removed_from": before,
            }

            await b.close()
    finally:
        STATUS.write_text(orig_json, encoding="utf-8")
        STATUS_JS.write_text(orig_js, encoding="utf-8")
        print("\nRestored original status.json and status.js")

    print("\n======= CHECKS =======")
    print("feed at top 1440:", results["desktop1440"]["ok_feed_top"], "stations", results["desktop1440"]["stations"])
    print("feed at top 1100:", results["medium1100"]["ok_feed_top"], "stations", results["medium1100"]["stations"])
    print("feed at top 900:", results["small900"]["ok_feed_top"], "stations", results["small900"]["stations"])
    print("added testbot:", results["added"]["has_testbot"], "stations", results["added"]["stations"])
    print("removed sales:", not results["removed"]["has_sales"], "no testbot:", not results["removed"]["has_testbot"], "stations", results["removed"]["stations"])
    print("baseline names count:", len(results["desktop1440"]["names"]))
    if LOGS:
        print("\n======= CONSOLE =======")
        print("\n".join(LOGS))
    else:
        print("NO CONSOLE ERRORS/WARNINGS")

    # Fail the script if checks didn't pass
    assert results["desktop1440"]["ok_feed_top"]
    assert results["medium1100"]["ok_feed_top"]
    assert results["small900"]["ok_feed_top"]
    assert results["desktop1440"]["stations"] == 21
    assert results["added"]["stations"] == 22 and results["added"]["has_testbot"]
    assert results["removed"]["stations"] == 20 and not results["removed"]["has_sales"] and not results["removed"]["has_testbot"]
    print("\nALL VERIFICATIONS PASSED")

asyncio.run(main())
