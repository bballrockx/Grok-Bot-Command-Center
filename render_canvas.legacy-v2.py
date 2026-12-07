# Render Infinite Ops Command Center canvas TSX from status.json.
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
STATUS_PATH = Path("/workspace/command-center/status.json")
OUT_PATH = Path("/workspace/command-center/command-center.canvas.tsx")

SMALL = {
    0: "zero", 1: "one", 2: "two", 3: "three", 4: "four", 5: "five",
    6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten",
    11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen", 15: "fifteen",
    16: "sixteen", 17: "seventeen", 18: "eighteen", 19: "nineteen", 20: "twenty",
    21: "twenty-one", 22: "twenty-two", 23: "twenty-three", 24: "twenty-four",
    25: "twenty-five", 26: "twenty-six", 27: "twenty-seven", 28: "twenty-eight",
    29: "twenty-nine", 30: "thirty",
}

def words(n: int) -> str:
    return SMALL.get(n, str(n))

def cap(n: int) -> str:
    s = words(n)
    return s[0].upper() + s[1:]

def parse_dt(value):
    if not value:
        return None
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=ET)
    return dt.astimezone(ET)

def fmt_snapshot(dt: datetime) -> str:
    return (
        dt.strftime("%A, %b ")
        + str(dt.day)
        + dt.strftime(", %Y, ")
        + dt.strftime("%I:%M %p").lstrip("0")
        + " ET"
    )

def fmt_updated(value) -> str:
    dt = parse_dt(value)
    if dt is None:
        return "Not reported"
    return (
        dt.strftime("%a, %b ")
        + str(dt.day)
        + dt.strftime(", ")
        + dt.strftime("%I:%M %p").lstrip("0")
        + " ET"
    )

def ts_str(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)

def normalize_status(value) -> str:
    allowed = {"active", "waiting", "idle", "blocked", "unknown", "inactive"}
    return value if value in allowed else "unknown"

def dept_name(dept_id: str, departments) -> str:
    for d in departments:
        if d.get("id") == dept_id:
            return d.get("name") or dept_id
    return dept_id or "Unknown"

def work_text(bot: dict) -> str:
    if bot.get("status") == "unknown" and not bot.get("work"):
        return "Status not yet reported."
    return bot.get("work") or "Status not yet reported."

def waiting_text(bot: dict) -> str:
    return bot.get("waitingOn") or "Nothing reported."

def name_list(bots) -> str:
    names = [b.get("name") or b.get("id") or "Unknown" for b in bots]
    if len(names) <= 2:
        return " and ".join(names)
    return ", ".join(names[:-1]) + ", and " + names[-1]

def feed_order(bots):
    grok = [b for b in bots if b.get("id") == "grokbot"]
    rest = [(i, b) for i, b in enumerate(bots) if b.get("id") != "grokbot"]

    def sort_key(item):
        i, b = item
        dt = parse_dt(b.get("lastUpdated"))
        stamp = dt.timestamp() if dt else float("-inf")
        return (-stamp, i)

    rest_sorted = [b for _, b in sorted(rest, key=sort_key)]
    return [b["id"] for b in grok + rest_sorted]

def render(data: dict) -> str:
    generated = parse_dt(data.get("generatedAt")) or datetime.now(ET)
    snapshot = fmt_snapshot(generated)
    departments = data.get("departments") or []
    bots = data.get("bots") or []

    bot_blocks = []
    for b in bots:
        status = normalize_status(b.get("status"))
        agent_id = b.get("agentId") or b.get("id")
        href = "grokbot://app/v1/agent?id=" + str(agent_id)
        bot_blocks.append(
            "  {\n"
            + "    id: " + ts_str(b.get("id") or "") + ",\n"
            + "    name: " + ts_str(b.get("name") or b.get("id") or "Unknown") + ",\n"
            + "    dept: " + ts_str(dept_name(b.get("dept") or "", departments)) + ",\n"
            + "    role: " + ts_str(b.get("role") or "") + ",\n"
            + "    status: " + ts_str(status) + ",\n"
            + "    work: " + ts_str(work_text(b)) + ",\n"
            + "    waitingOn: " + ts_str(waiting_text(b)) + ",\n"
            + "    updated: " + ts_str(fmt_updated(b.get("lastUpdated"))) + ",\n"
            + "    href: " + ts_str(href) + ",\n"
            + "  }"
        )

    order = feed_order(bots)
    order_literal = ",\n    ".join(ts_str(i) for i in order)

    waiting = [b for b in bots if normalize_status(b.get("status")) == "waiting"]
    inactive = [b for b in bots if normalize_status(b.get("status")) == "inactive"]
    unknown = [b for b in bots if normalize_status(b.get("status")) == "unknown"]
    blocked = [b for b in bots if normalize_status(b.get("status")) == "blocked"]
    n = len(bots)
    n_wait = len(waiting)

    if blocked:
        condition, callout_tone = "Condition Red", "danger"
    elif n_wait:
        condition, callout_tone = "Condition Yellow", "warning"
    else:
        condition, callout_tone = "Condition Green", "success"

    if n_wait == 0:
        callout_lead = "No bots are waiting on a decision from you. "
        live_waiting = "none waiting on you"
    elif n_wait == 1:
        callout_lead = "One bot is waiting on a decision from you. Open a chat from Waiting on you, below. "
        live_waiting = "1 waiting on you"
    else:
        callout_lead = cap(n_wait) + " bots are waiting on a decision from you. Open a chat from Waiting on you, below. "
        live_waiting = str(n_wait) + " waiting on you"

    caption_bits = [cap(n) + " current bots."]
    if inactive:
        verb = "is" if len(inactive) == 1 else "are"
        caption_bits.append(name_list(inactive) + " " + verb + " inactive.")
    if unknown:
        verb = "has" if len(unknown) == 1 else "have"
        caption_bits.append(name_list(unknown) + " " + verb + " no reported status yet.")
    caption_bits.append("Each name in the list below opens that bot's chat in Grok Bot.")
    stations_caption = " ".join(caption_bits)

    live_caption_js = (
        ts_str(condition + " · " + live_waiting + ". Roster snapshot ")
        + " + SNAPSHOT + "
        + ts_str(".")
    )
    summary_js = (
        ts_str("Open any bot's chat from this Page without leaving Grok Bot. Statuses are a snapshot as of ")
        + " + SNAPSHOT + "
        + ts_str(", not a live feed.")
    )

    return """import {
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

const SNAPSHOT = """ + ts_str(snapshot) + """;

const BOTS: Bot[] = [
""" + ",\n".join(bot_blocks) + """,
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
    """ + order_literal + """,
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
      summary={""" + summary_js + """}
      width="wide"
    >
      <Callout tone={""" + ts_str(callout_tone) + """} lead={""" + ts_str(condition) + """}>
        """ + callout_lead + """This roster is a snapshot from {SNAPSHOT} and does not update itself.
      </Callout>

      <Section
        heading="Live feed"
        caption={""" + live_caption_js + """}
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
        caption={""" + ts_str(stations_caption) + """}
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
"""

def main() -> None:
    data = json.loads(STATUS_PATH.read_text())
    text = render(data)
    OUT_PATH.write_text(text)
    print("Wrote", OUT_PATH, "chars", len(text), "bots", len(data.get("bots") or []))

if __name__ == "__main__":
    main()
