import mdClient from "./client.js";

// One doc per IST day: { _id: "2026-11-28", msgs, cmds, t: {texttotal..}, h: {"0": n .. "23": n} }.
// Counters are batched in memory and written every FLUSH_MS, so a message costs no DB round trip.
// shortcut: a crash loses up to FLUSH_MS of counts, upgrade if exact totals matter.
const daily = mdClient.db("MyBotDataDB").collection("DailyStats");
const TZ = "Asia/Kolkata";
const FLUSH_MS = 30_000;

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
const istParts = (d = new Date()) => {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
};

let buf = {}; // date -> { "msgs": n, "h.14": n, ... } (ready for $inc)
const bump = (...keys) => {
  const { date, hour } = istParts();
  const day = (buf[date] ||= {});
  for (const k of keys) day[k.replace("#", hour)] = (day[k.replace("#", hour)] || 0) + 1;
};

// field = the member counter name used by messages.js (texttotal, imagetotal, ...)
export const recordMessage = (field) => bump("msgs", `t.${field}`, "h.#");
export const recordCommandRun = () => bump("cmds");

export const flushDailyStats = async () => {
  const pending = buf;
  buf = {};
  await Promise.all(
    Object.entries(pending).map(([date, inc]) =>
      daily.updateOne({ _id: date }, { $inc: inc }, { upsert: true }).catch((e) => {
        console.error("[dailyStats flush]", e.message);
        const day = (buf[date] ||= {}); // put the counts back for the next flush
        for (const [k, n] of Object.entries(inc)) day[k] = (day[k] || 0) + n;
      }),
    ),
  );
};
setInterval(flushDailyStats, FLUSH_MS).unref();

// Last `days` days, oldest first, with empty days filled in as zeros.
export const getDailyStats = async (days) => {
  await flushDailyStats();
  const dates = Array.from({ length: days }, (_, i) =>
    istParts(new Date(Date.now() - (days - 1 - i) * 86_400_000)).date,
  );
  const docs = await daily.find({ _id: { $in: dates } }).toArray();
  const byDate = Object.fromEntries(docs.map((d) => [d._id, d]));
  return dates.map((date) => {
    const d = byDate[date] || {};
    return {
      date,
      msgs: d.msgs || 0,
      cmds: d.cmds || 0,
      types: d.t || {},
      hours: Array.from({ length: 24 }, (_, h) => d.h?.[h] || 0),
    };
  });
};
