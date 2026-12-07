Infinite Ops Command Center
===========================

This folder is a local copy of the 3D command-center page. Nothing here
is installed system-wide, and no administrator rights were used.

What was added
--------------
- This folder:  %LOCALAPPDATA%\InfiniteOps\CommandCenter\
- A Chrome/Edge app profile (window size and position):
    %LOCALAPPDATA%\InfiniteOps\CommandCenter\profile\
- Desktop shortcut:  "Infinite Ops Command Center"
  (opens the page in a Chrome or Edge app window that reopens at the
  size and place you last closed it)
- Startup shortcut:  "Infinite Ops Command Center Tray"
  (puts a tray icon next to the clock after you sign in)
- A system tray icon started for this session

How to use
----------
- Double-click the desktop shortcut to open the bridge.
- Or double-click the tray icon (orange/cyan delta) next to the clock.
- Right-click the tray icon for "Open Command Center" or "Exit".
- The LIVE FEED bar is at the top of the window. The crew roster on
  the left lists every current bot; new bots get a station, removed
  bots disappear, whenever the roster files are refreshed and you
  reopen the page.

What is new in this version
---------------------------
The crew roster on the left now has four tabs:
- Inbox    Bots waiting on you, oldest first, with how long (counted from
           each bot's last report, so the real wait is at least that long).
           Each item has Open chat and Copy loop-in (a ready-to-paste
           "Loop in @X and @Y on this" note; suggested teammates come from
           config.json on the box).
- Crew     Every bot, with a search box, pins (star), and a By dept /
           By business toggle that also regroups the 3D stations. Pins and
           the grouping choice are remembered in this app's profile folder.
- Routines Each bot's routines with schedule and last run. Stalled ones are
           flagged. Only routines saved as files on the box have a real
           last-run time; everything else says unknown.
- Changes  What changed since the last stored snapshot (about a day back).
Statuses older than 7 days are labelled "last known" (a small clock tag on
the station plate, in the roster, and in the live feed).

Keyboard shortcuts (press ? in the app):
  /  search      J / K  next / previous station     W  next waiting bot
  Enter or O  open chat    C  copy loop-in note    P  pin / unpin
  G  group by department / business    1-4  switch tab    Esc / R  reset

How to update
-------------
1. Copy the new command-center-app.zip over the old one (or into this
   folder).
2. In PowerShell (no admin needed):

   $dest = Join-Path $env:LOCALAPPDATA 'InfiniteOps\CommandCenter'
   New-Item -ItemType Directory -Force -Path $dest | Out-Null
   # If the zip is already in $dest, skip the copy.
   Expand-Archive -Path (Join-Path $dest 'command-center-app.zip') -DestinationPath $dest -Force
   powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dest 'Install-CommandCenter.ps1')

   A re-run refreshes the page, roster files, and shortcuts, and keeps
   the saved window-size profile.

How the bot list stays current
------------------------------
The page loads status.js (and, if it is served over http, status.json)
when it opens, and builds stations from that list. A file:// page
cannot call the box, so the list is only as fresh as those files.

To refresh the roster, regenerate the files on the box with:

   python3 /workspace/command-center/update.py --from-agents --stamp

then copy status.json, status.js, and index.html into this folder
(three-bundle.js and earth-hi.js sit beside them; they are the bundled 3D engine
and the NASA Earth textures, so the bridge works fully offline - no CDN)
(or re-run the install zip). For fully automatic freshness, either
set up a routine that regenerates and copies those files, or host
the page privately online so opening it always fetches the latest
status.json.


How chat works
--------------
- Click a station (or a name in the crew roster) to open its panel.
- "Open chat in Grok Bot" launches that bot's chat in the Grok Bot app
  (grokbot:// link). Chat itself is not inside this window.
- To loop other bots in, select them in the panel, copy the hand-off
  note, and paste it into the open chat. You can also open another
  bot's chat from the same panel.

How to remove
-------------
1. Right-click the tray icon and choose Exit (if it is running).
   Close the Command Center window if it is open.
2. Right-click Uninstall-CommandCenter.ps1 in this folder and choose
   "Run with PowerShell". That stops the tray, deletes both shortcuts,
   and deletes this folder (including the window-size profile).

You can also remove it by hand:
- Exit the tray icon
- Delete "Infinite Ops Command Center" from your Desktop
- Delete "Infinite Ops Command Center Tray" from your Startup folder
  (press Win+R, type  shell:startup  and press Enter)
- Delete this folder: %LOCALAPPDATA%\InfiniteOps\CommandCenter
