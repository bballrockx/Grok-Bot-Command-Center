Infinite Ops Command Center — Combined (test copy)
==================================================
This is a SEPARATE copy of the command center with a Knowledge tab fed by the Local Orchestrator.
It has no installer and creates no shortcut. It does not touch the installed app
(%LOCALAPPDATA%\InfiniteOps\CommandCenter) and keeps its own saved settings (io-ccx-* keys).

To try it: unzip to any folder (e.g. Downloads\cc-combined) and open index.html in Chrome or Edge.
Optional app-style window:  msedge --app="file:///C:/Users/<you>/Downloads/cc-combined/index.html"

Files: index.html, status.json/status.js (fleet snapshot), knowledge.js (display-only export of the
signed crew registry + decrypted shared records; contains no keys), three-bundle.js, earth-hi.js, earth-lo.js.
The page cannot run the Node orchestrator itself. knowledge.js is rebuilt on the box with:
  python3 knowledge/build_knowledge.py
To remove: delete the folder.
