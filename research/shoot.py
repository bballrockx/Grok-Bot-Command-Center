import asyncio, sys
from playwright.async_api import async_playwright
URL='http://127.0.0.1:8765/index.html?shot=1'
RED='http://127.0.0.1:8765/research/redalert-test.html?shot=1'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        logs=[]
        async def run(name, vp, mobile=False, action=None, wait=6000, url=None):
            ctx=await b.new_context(viewport=vp, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
            pg=await ctx.new_page()
            pg.on('console', lambda m: logs.append(f'[{name}] {m.type}: {m.text}') if m.type in('error','warning') else None)
            pg.on('pageerror', lambda e: logs.append(f'[{name}] PAGEERROR: {e}'))
            await pg.goto(url or URL); await pg.wait_for_function('window.__bridgeReady===true', timeout=60000)
            await pg.wait_for_timeout(wait)
            if action: await action(pg)
            await pg.screenshot(path=f'/workspace/command-center/screenshots-review/{name}.png')
            await ctx.close()
        async def panel(pg):
            await pg.evaluate("window.__bridge.focusBot('mogul')"); await pg.wait_for_timeout(3500)
        async def mob(pg):
            await pg.evaluate("window.__bridge.focusBot('cfo')"); await pg.wait_for_timeout(3500)
        await run('01-overview',{'width':1440,'height':900})
        await run('02-station-panel',{'width':1440,'height':900},action=panel)
        async def close(pg):
            await pg.evaluate("window.__bridge.view(4.5,3.2,1.5,7.5,1.6,-3.5)"); await pg.wait_for_timeout(1500)
        await run('05-closeup-bubbles',{'width':1440,'height':900},action=close)
        await run('06-redalert-test',{'width':1440,'height':900},url=RED,wait=6500)
        await run('03-mobile',{'width':412,'height':915},mobile=True)
        await run('04-mobile-panel',{'width':412,'height':915},mobile=True,action=mob)
        print('\n'.join(logs) or 'NO CONSOLE ERRORS/WARNINGS')
        await b.close()
asyncio.run(main())
