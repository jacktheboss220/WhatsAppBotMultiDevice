import mdClient from "./client.js";

// Warn/error log lines kept past a restart (the in-memory ring buffer is lost on every deploy).
// Expired by a TTL index, so the collection can't grow forever.
const logs = mdClient.db("MyBotDataDB").collection("BotLogs");
const KEEP_DAYS = Number(process.env.LOG_KEEP_DAYS) || 14;
const FLUSH_MS = 5_000;
const MAX_PENDING = 500;

logs.createIndex({ ts: 1 }, { expireAfterSeconds: KEEP_DAYS * 86_400 }).catch(() => {});

let pending = [];
// Never log from in here: console.error feeds pushLog, which feeds this file (infinite loop when Mongo is down).
export const persistLog = (entry) => {
  pending.push({ ...entry, ts: new Date(entry.ts) });
  if (pending.length > MAX_PENDING) pending.shift();
};

export const flushLogs = async () => {
  if (!pending.length) return;
  const batch = pending;
  pending = [];
  await logs.insertMany(batch, { ordered: false }).catch(() => {
    pending = batch.concat(pending).slice(-MAX_PENDING);
  });
};
setInterval(flushLogs, FLUSH_MS).unref();

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Newest first. q = case-insensitive text match, before = ts (ms) cursor for paging.
export const searchLogs = async ({ level = "all", q = "", before = 0, limit = 200 }) => {
  await flushLogs();
  const find = {};
  if (level !== "all") find.level = level;
  if (q) find.msg = { $regex: esc(String(q).slice(0, 100)), $options: "i" };
  if (+before) find.ts = { $lt: new Date(+before) };
  const rows = await logs
    .find(find)
    .sort({ ts: -1 })
    .limit(Math.min(+limit || 200, 1000))
    .toArray();
  return rows.map(({ _id, ts, ...r }) => ({ id: String(_id), ts: ts.getTime(), ...r }));
};
