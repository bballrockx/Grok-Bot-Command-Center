#!/usr/bin/env python3
"""Verify station chat panel: deep links use correct agent ids."""
import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path("/workspace/command-center")
OUT = ROOT / "screenshots-verify"
URL = "http://127.0.0.1:8765/index.html?shot=1"
CHROME = "/usr/bin/google-chrome"
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
LOGS = []

EXPECTED = {b["id"]: b["agentId"] for b in json.loads((ROOT / "status.json").read_text())["bots"]}

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=ARGS)
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        pg = await ctx.new_page()
        pg.on("console", lambda m: LOGS.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: LOGS.append(f"PAGEERROR: {e}"))
        await pg.goto(URL, wait_until="domcontentloaded")
        await pg.wait_for_function("window.__bridgeReady===true", timeout=60000)
        await pg.wait_for_timeout(3500)

        links = await pg.evaluate("() => window.__bridge.chatLinks")
        print("chatLinks:", len(links))
        missing = []
        bad = []
        for item in links:
            exp = EXPECTED.get(item["id"])
            href = item.get("href") or ""
            want = f"grokbot://app/v1/agent?id={exp}"
            if not exp:
                missing.append(item)
            elif href != want or item.get("agentId") != exp:
                bad.append((item, want))
        assert len(links) == 21, f"expected 21 chat links, got {len(links)}"
        assert not missing, missing
        assert not bad, bad
        print("All 21 __bridge.chatLinks match folder agent ids.")

        async def open_and_check(bot_id, shot_name, extra=None):
            await pg.evaluate(f"window.__bridge.focusBot({bot_id!r})")
            await pg.wait_for_timeout(2800)
            info = await pg.evaluate("""() => {
              const panel = document.getElementById('panel');
              const a = panel.querySelector('a.chat-btn');
              const note = document.getElementById('handoffNote');
              const picks = [...(document.querySelectorAll('#callPicks .pick')||[])].map(el => el.dataset.id);
              return {
                open: panel.classList.contains('open'),
                href: a && a.getAttribute('href'),
                agentId: a && a.getAttribute('data-agent-id'),
                botId: a && a.getAttribute('data-bot-id'),
                label: a && a.textContent.trim(),
                note: note && note.value,
                pickCount: picks.length,
                hasCallIn: !!document.getElementById('callPicks'),
                hasCopy: !!document.getElementById('copyHandoff'),
                disclaimer: (panel.innerText||'').includes('Chat happens in the Grok Bot app')
              };
            }""")
            if extra:
                await extra(pg)
            await pg.screenshot(path=str(OUT / f"{shot_name}.png"))
            return info

        async def pick_sales_mogul(pg):
            await pg.evaluate("""() => {
              for (const el of document.querySelectorAll('#callPicks .pick')) {
                if (el.dataset.id === 'sales' || el.dataset.id === 'mark') el.click();
              }
            }""")
            await pg.wait_for_timeout(400)

        mogul = await open_and_check("mogul", "06-panel-mogul-chat")
        print("MOGUL", mogul)
        assert mogul["open"] and mogul["disclaimer"] and mogul["hasCallIn"] and mogul["hasCopy"]
        assert mogul["href"] == f"grokbot://app/v1/agent?id={EXPECTED['mogul']}"
        assert mogul["agentId"] == EXPECTED["mogul"] and mogul["botId"] == "mogul"
        assert mogul["label"] == "OPEN CHAT IN GROK BOT" or mogul["label"].lower().startswith("open chat")
        assert mogul["pickCount"] == 20

        sales = await open_and_check("sales", "07-panel-sales-chat")
        print("SALES", sales)
        assert sales["href"] == f"grokbot://app/v1/agent?id={EXPECTED['sales']}"
        assert sales["agentId"] == EXPECTED["sales"]

        grok = await open_and_check("grokbot", "08-panel-grokbot-handoff", pick_sales_mogul)
        note = await pg.evaluate("() => document.getElementById('handoffNote').value")
        print("GROK note after pick:", note)
        assert "Loop in" in note and "@Sales" in note and "@Mark" in note
        # primary link still Grok Bot, not the picked bots
        href = await pg.evaluate("() => document.querySelector('#panel a.chat-btn').getAttribute('href')")
        assert href == f"grokbot://app/v1/agent?id={EXPECTED['grokbot']}"

        # Captain panel waiting-list links
        await pg.evaluate("window.__bridge.resetView(); window.__bridge.openCaptain();")
        await pg.wait_for_timeout(2800)
        cap = await pg.evaluate("""() => {
          const panel = document.getElementById('panel');
          const links = [...panel.querySelectorAll('a[href^="grokbot://app/v1/agent?id="]')].map(a => ({
            href: a.getAttribute('href'), agentId: a.getAttribute('data-agent-id'), botId: a.getAttribute('data-bot-id'), text: a.textContent.trim()
          }));
          return { open: panel.classList.contains('open'), links, text: panel.innerText.slice(0, 400) };
        }""")
        await pg.screenshot(path=str(OUT / "09-panel-captain-chats.png"))
        print("CAPTAIN links", len(cap["links"]), cap["links"][:3], "...")
        assert cap["open"]
        assert any(l["botId"] == "grokbot" and l["href"] == f"grokbot://app/v1/agent?id={EXPECTED['grokbot']}" for l in cap["links"])
        # every captain link id is a known agent
        for l in cap["links"]:
            assert l["agentId"] in EXPECTED.values(), l
            assert l["href"] == f"grokbot://app/v1/agent?id={l['agentId']}"

        await ctx.close()
        await b.close()

    if LOGS:
        print("\n======= CONSOLE =======")
        print("\n".join(LOGS))
    else:
        print("NO CONSOLE ERRORS/WARNINGS")
    print("\nALL CHAT PANEL VERIFICATIONS PASSED")

asyncio.run(main())
