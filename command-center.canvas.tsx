import {
  Page,
  Section,
  Text,
  Table,
  Status,
  LinkCards,
  Callout,
  CodeBlock,
  Bars,
  Rows,
  Segmented,
  BackToTop,
  useState,
} from "grok/canvas";

type BotStatus = "active" | "waiting" | "idle" | "blocked" | "unknown" | "inactive";
type Filter = "all" | "waiting" | "active" | "idle" | "inactive" | "unknown";

interface Bot {
  id: string;
  name: string;
  dept: string;
  role: string;
  status: BotStatus;
  work: string;
  waitingOn: string;
  updated: string;
  href: string;
}

const SNAPSHOT = "Saturday, Nov 28, 2026, 5:53 AM ET";

const BOTS: Bot[] = [
  {
    id: "grokbot",
    name: "Grok Bot",
    dept: "Command / Ops",
    role: "Primary assistant: takes Derek's requests and routes them to the right bot",
    status: "waiting",
    work: "Building this command center; FurBaby customizer fix and Blotato setup are queued and on hold.",
    waitingOn: "Your or Claude's review of the FurBaby customizer fix; your Blotato sign-in; your OK to post the Telegram intro.",
    updated: "Mon, Nov 23, 1:55 AM ET",
    href: "grokbot://app/v1/agent?id=e4b6c5a6-6c08-57c5-aa68-d8351cf26bcd",
  },
  {
    id: "overseer",
    name: "Overseer",
    dept: "Command / Ops",
    role: "CEO bot: sets priorities and coordinates the other bots",
    status: "waiting",
    work: "Leading the Etsy Google Sheets wedding planner launch.",
    waitingOn: "Your OK to post its Telegram intro.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=21819aee-d6ed-5063-babf-56d441b602d7",
  },
  {
    id: "seraphina",
    name: "Seraphina Vera",
    dept: "Command / Ops",
    role: "Chief of staff: coordinates across bots and protects Derek's time",
    status: "waiting",
    work: "Helping launch the Etsy wedding planner and keeping the Orbital Command ops app on track.",
    waitingOn: "Your OK to post her Telegram intro.",
    updated: "Wed, Nov 18, 6:27 PM ET",
    href: "grokbot://app/v1/agent?id=5d13aade-b166-5302-b3e0-f0524d0d70c0",
  },
  {
    id: "mogul",
    name: "Mogul",
    dept: "Engineering",
    role: "Niche directory site builder (StairliftTechs)",
    status: "waiting",
    work: "Finished the StairliftTechs lead-test plan; advises no ad spend until a local dealer signs an exclusive lead deal. Weekday 8 AM ET brief.",
    waitingOn: "Your call on spend, a Google Ads account and any dealer deal or outreach.",
    updated: "Fri, Nov 20, 5:51 PM ET",
    href: "grokbot://app/v1/agent?id=fee5a18e-06ea-5d8e-931a-d6512406fcef",
  },
  {
    id: "printly",
    name: "Printly",
    dept: "Engineering",
    role: "Printful print-on-demand artwork and listings",
    status: "idle",
    work: "Cheer Mom tee line is on hold; keeps a reusable transparency checklist for t-shirt art.",
    waitingOn: "Your OK to post its Telegram intro. Printful access was not connected as of Oct 13.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=977762b7-8243-52f1-8ac9-89ebc9e1ab59",
  },
  {
    id: "ranker",
    name: "Ranker",
    dept: "Engineering",
    role: "SEO planner and auditor",
    status: "idle",
    work: "Delivered the 90-day SEO plan for the stairlift repair-finder to Mogul.",
    waitingOn: "Nothing reported.",
    updated: "Wed, Nov 18, 11:35 PM ET",
    href: "grokbot://app/v1/agent?id=0c0e320c-0d4f-5f42-bfeb-304effabdb2d",
  },
  {
    id: "designer",
    name: "FurBaby Designer",
    dept: "Engineering",
    role: "Design bot for FurBaby Designs (inactive until Derek activates)",
    status: "inactive",
    work: "Inactive / on hold until Derek explicitly activates this bot.",
    waitingOn: "Explicit activation in this bot's own chat.",
    updated: "Sat, Nov 28, 5:53 AM ET",
    href: "grokbot://app/v1/agent?id=79b2b78e-10a3-58e6-bc59-f0258023705b",
  },
  {
    id: "reese",
    name: "Reese",
    dept: "Science / Research",
    role: "Research bot: sourced answers to any question",
    status: "active",
    work: "Runs a weekly Tampa Cybercab/Robotaxi watch (plus Texas commercial news), Mondays about 8 AM ET; first run Nov 23.",
    waitingOn: "Nothing reported.",
    updated: "Thu, Nov 19, 3:55 PM ET",
    href: "grokbot://app/v1/agent?id=2fbd0c24-2848-5295-ad13-5257dbc423c6",
  },
  {
    id: "reddi",
    name: "Reddi",
    dept: "Science / Research",
    role: "Reddit research assistant",
    status: "idle",
    work: "Last mapped photo-upload problems and fixes for FurBaby Designs (Oct 30).",
    waitingOn: "Your OK to post its Telegram intro.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=2602f1ff-fffa-5f20-aee8-441921d4d06b",
  },
  {
    id: "stormi",
    name: "Stormi",
    dept: "Science / Research",
    role: "Story writer (Nightward serial)",
    status: "idle",
    work: "Writes the Nightward bedtime serial; updated the wedding planner FAQ with the upgrade policy.",
    waitingOn: "Your OK to post her Telegram intro.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=93923226-b813-53c3-aa35-6773cab719dd",
  },
  {
    id: "guider",
    name: "Guider",
    dept: "Science / Research",
    role: "Writes instructional PDF guides to sell",
    status: "waiting",
    work: "FurBaby Care Guide and printables pack are done; training and DIY pet crafts guides are next.",
    waitingOn: "Canva cover artwork; your OK to post its Telegram intro.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=f064552b-f8f7-5148-a772-2b4ca44fdfbb",
  },
  {
    id: "mark",
    name: "Mark",
    dept: "Communications / Marketing",
    role: "Social media marketer and creative director for FurBaby Designs",
    status: "active",
    work: "Writing brand-host videos and captions; Blotato is connected to Instagram, TikTok, X and Facebook. YouTube linking is next.",
    waitingOn: "Nothing reported.",
    updated: "Wed, Nov 18, 11:28 PM ET",
    href: "grokbot://app/v1/agent?id=f859e81a-1a3a-5c21-be35-6e16b269c484",
  },
  {
    id: "newsletterer",
    name: "Newsletterer",
    dept: "Communications / Marketing",
    role: "Runs the FurBaby Designs customer newsletter",
    status: "waiting",
    work: "Setting up Shopify Email for FurBaby Designs; GroomerList and StairliftTechs email work is paused.",
    waitingOn: "Whether to remove the paused sign-ups line from its Telegram intro.",
    updated: "Wed, Nov 18, 11:35 PM ET",
    href: "grokbot://app/v1/agent?id=cecd602b-99fd-5ab4-9fdf-1f003316d4de",
  },
  {
    id: "ugc",
    name: "UGC Creator",
    dept: "Communications / Marketing",
    role: "AI UGC-style videos in Higgsfield",
    status: "waiting",
    work: "Set up with starter scripts; ready to make videos.",
    waitingOn: "Your first product or campaign brief.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=14ad6c8d-cfc6-5d93-8b7c-b9a178931522",
  },
  {
    id: "higgy",
    name: "Higgy",
    dept: "Communications / Marketing",
    role: "Higgsfield image and video creator",
    status: "active",
    work: "Preparing FurBaby Designs ad and social clips.",
    waitingOn: "Your OK to post its Telegram intro.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=af54a9fe-0d24-55d0-b396-72c67ddf990d",
  },
  {
    id: "sales",
    name: "Sales",
    dept: "Communications / Marketing",
    role: "Traffic and sales growth lead for FurBaby Designs, GroomerList, and StairliftTechs",
    status: "unknown",
    work: "Status not yet reported.",
    waitingOn: "Nothing reported.",
    updated: "Not reported",
    href: "grokbot://app/v1/agent?id=6aca1db6-f0ef-5013-9fb2-681d1c82e39d",
  },
  {
    id: "kaltor",
    name: "Kaltor",
    dept: "Tactical / Finance",
    role: "Trader bot (paper trading only)",
    status: "active",
    work: "Running a paper-only swing strategy on Alpaca; Friday had 1 new fill and 2 stops hit. No live money.",
    waitingOn: "Live trading stays off until you fund an account and approve.",
    updated: "Fri, Nov 20, 3:51 PM ET",
    href: "grokbot://app/v1/agent?id=7375f130-a5b3-586c-8702-fae0966f62ba",
  },
  {
    id: "stockwatch",
    name: "Stock Watch",
    dept: "Tactical / Finance",
    role: "Watches Derek's long-term tickers (report only, no trading)",
    status: "active",
    work: "Weekly report: all 12 watchlist names fell last week, each more than the S&P 500.",
    waitingOn: "Nothing reported.",
    updated: "Sun, Nov 22, 6:13 PM ET",
    href: "grokbot://app/v1/agent?id=bac1bdb0-daf7-5032-96ec-d4a86f7cb564",
  },
  {
    id: "cfo",
    name: "FurBaby CFO",
    dept: "Tactical / Finance",
    role: "Read-only finance tracker for FurBaby Designs",
    status: "waiting",
    work: "Runs weekday 6 PM and Monday reviews; Shopify only so far. The Nov 17 order was a test, so no real orders yet.",
    waitingOn: "A Meta ads data source so it can add ad spend and ROAS.",
    updated: "Wed, Nov 18, 6:28 PM ET",
    href: "grokbot://app/v1/agent?id=af13792c-ebe3-554e-a30c-6e72cd2fe0b3",
  },
  {
    id: "sportty",
    name: "Sportty",
    dept: "Tactical / Finance",
    role: "NBA paper-betting picks vs. Kalshi prices",
    status: "active",
    work: "Paper bet placed: Nuggets over Bulls (Nov 22). Log: 1 open bet, $0 net.",
    waitingOn: "Nothing reported.",
    updated: "Sun, Nov 22, 5:59 PM ET",
    href: "grokbot://app/v1/agent?id=4cbeea93-3c33-59b9-a7c3-6ee374441cd6",
  },
  {
    id: "support",
    name: "FurBaby Support",
    dept: "Personnel",
    role: "Customer service assistant for FurBaby Designs (inactive until Derek activates)",
    status: "inactive",
    work: "Inactive / on hold until Derek explicitly activates this bot.",
    waitingOn: "Explicit activation in this bot's own chat.",
    updated: "Sat, Nov 28, 5:53 AM ET",
    href: "grokbot://app/v1/agent?id=1ab02763-9dc9-5627-a1ba-b75ebdeb1d8f",
  },
  {
    id: "bridgekeeper",
    name: "Bridge Keeper",
    dept: "Personnel",
    role: "Keeps Derek Dean's Infinite Ops Command Center current (timezone America/New_York; report times in ET).",
    status: "unknown",
    work: "Status not yet reported.",
    waitingOn: "Nothing reported.",
    updated: "Not reported",
    href: "grokbot://app/v1/agent?id=9351be73-76c4-5a15-a45e-85eab9dcb89e",
  },
];

const COUNTS: Record<Filter, number> = {
  all: BOTS.length,
  waiting: BOTS.filter((b) => b.status === "waiting").length,
  active: BOTS.filter((b) => b.status === "active").length,
  idle: BOTS.filter((b) => b.status === "idle").length,
  inactive: BOTS.filter((b) => b.status === "inactive").length,
  unknown: BOTS.filter((b) => b.status === "unknown").length,
};

function statusLabel(status: BotStatus): string {
  if (status === "waiting") return "Waiting on Derek";
  if (status === "active") return "Active";
  if (status === "idle") return "Idle";
  if (status === "blocked") return "Blocked";
  if (status === "inactive") return "Inactive";
  return "Unknown";
}

function statusTone(status: BotStatus): "success" | "warning" | "danger" | "neutral" {
  if (status === "active") return "success";
  if (status === "waiting") return "warning";
  if (status === "blocked") return "danger";
  return "neutral";
}

function statusPill(status: BotStatus) {
  return <Status tone={statusTone(status)}>{statusLabel(status)}</Status>;
}

function chatLinks(bots: Bot[]) {
  return bots.map((b) => ({
    title: b.name,
    site: b.dept + " · " + statusLabel(b.status),
    date: b.updated === "Not reported" ? undefined : b.updated,
    href: b.href,
  }));
}

function rowStatus(status: BotStatus): { label: string; tone?: "success" | "warning" | "danger" } {
  const label = statusLabel(status);
  const tone = statusTone(status);
  if (tone === "neutral") return { label };
  return { label, tone };
}

function feedRows() {
  const order = [
    "grokbot",
    "designer",
    "support",
    "stockwatch",
    "sportty",
    "mogul",
    "kaltor",
    "reese",
    "ranker",
    "newsletterer",
    "mark",
    "overseer",
    "printly",
    "reddi",
    "stormi",
    "guider",
    "ugc",
    "higgy",
    "cfo",
    "seraphina",
    "sales",
    "bridgekeeper",
  ];
  const byId: Record<string, Bot> = {};
  for (const b of BOTS) byId[b.id] = b;
  return order.flatMap((id) => {
    const b = byId[id];
    if (!b) return [];
    return [{
      title: b.name,
      detail: b.work,
      meta: b.updated,
      status: rowStatus(b.status),
    }];
  });
}

function stationBlocks(bots: Bot[]) {
  return (
    <>
      <Table
        columns={["Bot", "Dept", "Status", "Role", "Current work", "Updated"]}
        align={["start", "start", "start", "start", "start", "end"]}
        rows={bots.map((b) => [
          b.name,
          b.dept,
          statusPill(b.status),
          b.role,
          b.work,
          b.updated,
        ])}
      />
      <LinkCards links={chatLinks(bots)} />
    </>
  );
}

export default function App() {
  const [filter, setFilter] = useState<Filter>("all");
  const waiting = BOTS.filter((b) => b.status === "waiting");
  const shown = filter === "all" ? BOTS : BOTS.filter((b) => b.status === filter);

  return (
    <Page
      title="Infinite Ops Command Center"
      summary={"Open any bot's chat from this Page without leaving Grok Bot. Statuses are a snapshot as of " + SNAPSHOT + ", not a live feed."}
      width="wide"
    >
      <Callout tone={"warning"} lead={"Condition Yellow"}>
        Eight bots are waiting on a decision from you. Open a chat from Waiting on you, below. This roster is a snapshot from {SNAPSHOT} and does not update itself.
      </Callout>

      <Section
        heading="Live feed"
        caption={"Condition Yellow · 8 waiting on you. Roster snapshot " + SNAPSHOT + "."}
      >
        <Bars
          emphasis={0}
          bars={[
            { label: "Waiting", value: COUNTS.waiting, display: String(COUNTS.waiting) },
            { label: "Active", value: COUNTS.active, display: String(COUNTS.active) },
            { label: "Idle", value: COUNTS.idle, display: String(COUNTS.idle) },
            { label: "Inactive", value: COUNTS.inactive, display: String(COUNTS.inactive) },
            { label: "Unknown", value: COUNTS.unknown, display: String(COUNTS.unknown) },
          ]}
        />
        <Rows rows={feedRows()} />
      </Section>

      <Section heading="Waiting on you">
        <Table
          columns={["Bot", "Waiting on", "Updated"]}
          align={["start", "start", "end"]}
          rows={waiting.map((b) => [b.name, b.waitingOn, b.updated])}
        />
        <LinkCards links={chatLinks(waiting)} />
      </Section>

      <Section heading="Loop in other bots">
        <Text>
          There is no separate group-chat room on this Page. To bring teammates into a task, open one bot's chat, then @mention the others in your message. Bots can message teammates from there. You can copy the note below and fill in the request.
        </Text>
        <CodeBlock>{"Loop in @Mark and @Sales on this: "}</CodeBlock>
      </Section>

      <Section
        heading="All stations"
        caption={"Twenty-two current bots. FurBaby Designer and FurBaby Support are inactive. Sales and Bridge Keeper have no reported status yet. Each name in the list below opens that bot's chat in Grok Bot."}
        actions={
          <Segmented<Filter>
            value={filter}
            onChange={(value: Filter) => setFilter(value)}
            options={[
              { value: "all", label: "All", count: COUNTS.all },
              { value: "waiting", label: "Waiting", count: COUNTS.waiting },
              { value: "active", label: "Active", count: COUNTS.active },
              { value: "idle", label: "Idle", count: COUNTS.idle },
              { value: "inactive", label: "Inactive", count: COUNTS.inactive },
              { value: "unknown", label: "Unknown", count: COUNTS.unknown },
            ]}
          />
        }
      >
        {stationBlocks(shown)}
      </Section>

      <BackToTop />
    </Page>
  );
}
