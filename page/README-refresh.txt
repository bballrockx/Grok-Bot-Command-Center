Infinite Ops Command Center — refresh runbook (for Bridge Keeper)
=================================================================
Run on the box, in this order, every refresh (morning, and the 6 PM ET run):

  1. python3 /workspace/command-center/update.py --from-agents --stamp

     Writes (all in /workspace/command-center):
       status.json, status.js, index.html   desktop app data (copy to the PC separately)
       page/page-data.ts.txt                the data block for the in-app Page
       digest.txt                           daily digest text (needs-you oldest first,
                                            stale statuses, stalled routines, changes
                                            since yesterday)
       digest-weekly.txt                    same, but "changes" compare against a
                                            snapshot ~7 days old (Sunday digest)
       state/snapshots/status-*.json        history used for "since yesterday"
                                            (a run within 1 h of the last one replaces
                                            it; 40 kept). Use --no-snapshot for tests.
     Settings live in config.json (pins, business grouping, suggested loop-in bots,
     stale threshold, routines the bots themselves reported).

  2. Update the Page (canvas c3ede7b7-5712-46f4-80e1-4826654e34f2). Load the canvas skill
     first. ReadCanvas it, then replace the block between the lines
         // BEGIN DATA ...
         // END DATA
     (inclusive) with the full contents of page/page-data.ts.txt, using one EditCanvas
     call (old_string = the whole existing block exactly as ReadCanvas shows it;
     new_string = the file contents). Everything outside that block is static code and
     must not change. Share the Page URL only once the edit succeeds.

Rules that still apply: never invent a status or a routine run time; unknown stays
unknown; inactive bots stay inactive. Routines with no file on the box are "unknown",
not "none".

Item notes
  - "Waiting N days" counts from the bot's last report (lastUpdated), so it is a floor.
  - Statuses older than staleAfterDays (7) are labelled "Last known, N d ago".
  - Loop-in suggestions are config guesses, not facts about the bots.
