import { insertReminder, getUserReminders, deleteReminder } from "../../db/reminders.js";
import { askHeavy } from "../../utils/chat.js";
import { buttonReply, listReply } from "../../utils/buttons.js";
import notifyOwner from "../../notify/owner.js";
import {
  commandsPublic,
  commandsMembers,
  commandsAdmins,
  commandsOwners,
} from "../../utils/commandLoader.js";

const prefix = process.env.PREFIX;
// "-epic" / "-joke x" → the text when its first word is a real command, else null.
// remind itself is refused: a scheduled remind would add a new reminder on every run.
const asCommand = (text) => {
  if (!text.startsWith(prefix)) return null;
  const name = text.slice(prefix.length).split(/ +/)[0].toLowerCase();
  const known =
    commandsPublic[name] || commandsMembers[name] || commandsAdmins[name] || commandsOwners[name];
  return known && !["remind", "reminder"].includes(name) ? text : null;
};

const MAX_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING = 20; // per user, so nobody can flood the DB or a group with reminders
const UNITS = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };
const REPEATS = ["daily", "weekly"];

const pad = (n) => String(n).padStart(2, "0");

// "30m", "2h", "3d", "1w" → ms, or null
const parseRelative = (str) => {
  const m = str?.match(/^(\d+)(m|h|d|w)$/i);
  if (!m) return null;
  const ms = parseInt(m[1]) * UNITS[m[2].toLowerCase()];
  return ms > 0 && ms <= MAX_MS ? ms : null;
};

// "1:30PM", "9AM", "13:30" → Date in IST, or null
const parseSpecificTime = (str) => {
  const m12 = str?.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/i);
  const m24 = str?.match(/^(\d{1,2}):(\d{2})$/);
  let h, min;
  if (m12) {
    h = parseInt(m12[1]);
    min = parseInt(m12[2] || "0");
    const pm = m12[3].toLowerCase() === "pm";
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  } else if (m24) {
    h = parseInt(m24[1]);
    min = parseInt(m24[2]);
  } else return null;

  if (h > 23 || min > 59) return null;

  const now = new Date();
  // today's date in IST as YYYY-MM-DD
  const istDate = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  // build ISO with explicit IST offset so JS parses correctly
  let target = new Date(`${istDate}T${pad(h)}:${pad(min)}:00+05:30`);
  // if that time already passed today, move to tomorrow
  if (target <= now) target = new Date(target.getTime() + 86_400_000);
  return target;
};

const formatIST = (date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

// "YYYY-MM-DD" → end of that day in IST, or null if not a real date or not after `after`
const parseUntil = (str, after) => {
  const d = new Date(`${str}T23:59:59+05:30`);
  const real = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === str; // rejects Feb 31
  return real && d > after ? d : null;
};

const formatDay = (date) =>
  date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const MAX_NATURAL_CHARS = 300;

const nowPrompt = () =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "short",
    hour12: false,
  }).format(new Date());

const NATURAL_SYSTEM = `You turn a reminder request into JSON. Reply with ONLY one JSON object, no prose:
{"at":"YYYY-MM-DDTHH:mm","text":"...","repeat":"daily"|"weekly"|null,"until":"YYYY-MM-DD"|null}
- "at" is the first time to fire, in IST (24-hour), and must be in the future. A time of day with no date means its next occurrence.
- "text" is what to remind about, in the user's own language, without the time words. If the user wants a bot command run ("run epic", "${prefix}joke"), "text" is that command exactly as typed with the prefix, e.g. "${prefix}epic".
- "repeat" is only set when the user asks for it ("every day", "every Monday").
- "until" is the last day of a repeat ("every day until Dec 20", "for the next 2 weeks"); null when not asked or when "repeat" is null.
If no time can be determined, reply {"error":true}.`;

// Free-form request ("tomorrow evening call mom") → { remindAt, text, repeat } or null.
// Nemotron has no structured-output mode, so the JSON is extracted and validated here.
const parseNatural = async (input) => {
  let raw;
  try {
    raw = await askHeavy(
      [
        { role: "system", content: NATURAL_SYSTEM },
        { role: "user", content: `Current time (IST): ${nowPrompt()}\nRequest: ${input}` },
      ],
      { maxTokens: 150 },
    );
  } catch (err) {
    console.error("[remind] natural parse failed:", err.message);
    return null;
  }
  let data;
  try {
    data = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0]);
  } catch {
    return null;
  }
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data?.at)
    ? new Date(`${data.at}:00+05:30`)
    : null;
  const text = typeof data?.text === "string" ? data.text.trim() : "";
  if (!at || isNaN(at) || at <= new Date() || !text) return null;
  const repeat = REPEATS.includes(data.repeat) ? data.repeat : null;
  // an until the user asked for but we can't validate must fail, not silently repeat forever
  const until = data.until && repeat ? parseUntil(data.until, at) : null;
  if (data.until && repeat && !until) return null;
  return { remindAt: at, text, repeat, until };
};

const HELP_TEXT =
  `*Reminder Command*\n\n` +
  `*Relative:* \`remind <time> <message>\`\n` +
  `*Specific:* \`remind 1:30PM <message>\`\n` +
  `*Repeat:* add \`repeat daily\` or \`repeat weekly\`\n` +
  `*End date:* with repeat, add \`until 2026-12-31\` _(last day, IST)_\n` +
  `*List:* \`remind list\`\n` +
  `*For someone else (groups):* \`remind @user 9PM medicine\`\n` +
  `*Cancel:* \`remind cancel <number>\`\n` +
  `*Or just say it:* \`remind tomorrow 6pm call mom\`\n\n` +
  `*Time formats:*\n` +
  `• \`10m\` \`2h\` \`3d\` \`1w\` _(max 7 days)_\n` +
  `• \`1:30PM\` \`9AM\` \`13:30\` _(IST, today or tomorrow)_\n\n` +
  `*Examples:*\n` +
  `\`remind 30m call mom\`\n` +
  `\`remind 9:00AM standup repeat daily\`\n` +
  `\`remind 1w project review repeat weekly\`\n` +
  `\`remind 9AM take medicine repeat daily until 2026-12-31\`\n` +
  `\`remind 9AM ${prefix}epic repeat daily until 2026-12-17\` _(runs the command; no media/reply commands)_\n` +
  `\`remind every day at 8am gym until Dec 31\``;

const handler = async (sock, msg, from, rawArgs, msgInfoObj) => {
  const { senderJid, sendMessageWTyping, isOwner, useButtons, isGroup, extendedMessageOriginal } =
    msgInfoObj;

  // "remind @user ..." aims the reminder at that person; only a leading tag counts, so a tag
  // inside the message ("call @bob") stays text
  let args = rawArgs;
  let target = null;
  if (args[0]?.startsWith("@")) {
    const tagged = extendedMessageOriginal?.mentionedJid?.find((j) =>
      args[0].startsWith(`@${j.split("@")[0]}`),
    );
    if (!isGroup || !tagged)
      return msgInfoObj.fail("To remind someone else, tag them in a group.");
    if (tagged !== senderJid) target = tagged;
    args = args.slice(1);
  }

  if (!args[0]) return sendMessageWTyping(from, { text: HELP_TEXT }, { quoted: msg });

  // remind list
  if (args[0] === "list") {
    const pending = await getUserReminders(senderJid);
    if (!pending.length)
      return sendMessageWTyping(from, { text: "No pending reminders." }, { quoted: msg });
    const lines = pending
      .map((r, i) => {
        const repeatNote = r.repeat
          ? ` _(repeats ${r.repeat}${r.until ? ` until ${formatDay(r.until)}` : ""})_`
          : "";
        const who = r.to ? (r.to === senderJid ? " _(set for you)_" : " _(for someone else)_") : "";
        return `*${i + 1}.* ${r.text}${who}${repeatNote}\n    ⏰ ${formatIST(r.remindAt)} IST`;
      })
      .join("\n\n");
    // rows cancel by id, not by position, so a stale list can't cancel a different reminder
    const rows = pending.map((r, i) => ({
      label: `Cancel #${i + 1}`,
      desc: `${r.text} · ${formatIST(r.remindAt)}`,
      cmd: `remind cancel ${r._id}`,
    }));
    return sendMessageWTyping(
      from,
      listReply(
        `*Your pending reminders:*\n\n${lines}`,
        { button: "Cancel one", title: "Cancel a reminder", rows },
        useButtons,
      ),
      { quoted: msg },
    );
  }

  // remind cancel <n>
  if (args[0] === "cancel") {
    const byId = /^[0-9a-f]{24}$/i.test(args[1] ?? "");
    const n = parseInt(args[1]);
    if (!byId && (!n || n < 1))
      return sendMessageWTyping(
        from,
        { text: "Usage: `remind cancel <number>`\nSee yours with `remind list`." },
        { quoted: msg },
      );
    const pending = await getUserReminders(senderJid);
    const target = byId ? pending.find((r) => String(r._id) === args[1]) : pending[n - 1];
    if (!target)
      return sendMessageWTyping(
        from,
        {
          text: byId
            ? "❌ That reminder is already gone."
            : `❌ No reminder #${n}. You have ${pending.length} pending.`,
        },
        { quoted: msg },
      );
    await deleteReminder(target._id, senderJid);
    return sendMessageWTyping(from, { text: `✅ Cancelled: _${target.text}_` }, { quoted: msg });
  }

  // strip "repeat <interval>" from args before parsing text
  const repeatIdx = args.indexOf("repeat");
  const repeatVal = repeatIdx !== -1 ? args[repeatIdx + 1]?.toLowerCase() : null;
  const cleanArgs =
    repeatIdx !== -1
      ? [
          ...args.slice(0, repeatIdx),
          ...args.slice(repeatIdx + (REPEATS.includes(repeatVal) ? 2 : 1)),
        ]
      : args;

  // strip "until YYYY-MM-DD" too; only a real date shape counts, so "wait until Friday" stays text
  const untilIdx = cleanArgs.findIndex(
    (a, i) => a.toLowerCase() === "until" && /^\d{4}-\d{2}-\d{2}$/.test(cleanArgs[i + 1] ?? ""),
  );
  const untilStr = untilIdx !== -1 ? cleanArgs[untilIdx + 1] : null;
  const textArgs =
    untilIdx !== -1 ? cleanArgs.filter((_, i) => i !== untilIdx && i !== untilIdx + 1) : cleanArgs;

  // checked before parsing so a full queue never spends an LLM call
  const pendingCount = (await getUserReminders(senderJid)).filter(
    (r) => r.jid === senderJid,
  ).length;
  if (pendingCount >= MAX_PENDING)
    return sendMessageWTyping(
      from,
      {
        text: `❌ You already have ${pendingCount} pending reminders (max ${MAX_PENDING}). Cancel some with \`remind cancel <number>\`.`,
      },
      { quoted: msg },
    );

  // strict syntax first: free, instant, no API call
  const timeStr = textArgs[0];
  const specificTime = parseSpecificTime(timeStr);
  const relativeMs = specificTime === null ? parseRelative(timeStr) : null;

  let remindAt, text, repeat, until;
  if (specificTime || relativeMs) {
    text = textArgs.slice(1).join(" ").trim();
    if (!text)
      return sendMessageWTyping(
        from,
        { text: "❌ Reminder message can't be empty.\nExample: `remind 30m call mom`" },
        { quoted: msg },
      );
    remindAt = specificTime ?? new Date(Date.now() + relativeMs);
    repeat = repeatVal && REPEATS.includes(repeatVal) ? repeatVal : null;
    if (untilStr) {
      until = repeat ? parseUntil(untilStr, remindAt) : null;
      if (!until)
        return sendMessageWTyping(
          from,
          {
            text: "❌ `until <YYYY-MM-DD>` needs `repeat daily|weekly` and a real date after the first reminder.\nExample: `remind 9AM gym repeat daily until 2026-12-31`",
          },
          { quoted: msg },
        );
    }
  } else {
    const input = args.join(" ");
    const parsed = input.length <= MAX_NATURAL_CHARS ? await parseNatural(input) : null;
    if (!parsed)
      return sendMessageWTyping(
        from,
        {
          text: `❌ Couldn't understand the time in \`${input.slice(0, 60)}\`.\nUse: \`10m\` \`2h\` \`3d\` \`1w\`, \`1:30PM\` \`9AM\` \`13:30\` (IST), or e.g. \`remind tomorrow 6pm call mom\`.`,
        },
        { quoted: msg },
      );
    ({ remindAt, text, repeat, until } = parsed);
    if (remindAt - Date.now() > MAX_MS)
      return sendMessageWTyping(
        from,
        { text: "❌ Reminders can be at most 7 days away." },
        { quoted: msg },
      );
  }

  if (text.startsWith(prefix) && /^remind(er)?$/i.test(text.slice(prefix.length).split(/ +/)[0]))
    return sendMessageWTyping(
      from,
      { text: "❌ The remind command can't be scheduled as a command." },
      { quoted: msg },
    );
  const command = asCommand(text);
  if (command && target) return msgInfoObj.fail("You can't schedule a command for someone else.");
  const { insertedId } = await insertReminder({
    jid: senderJid,
    from,
    text,
    to: target,
    remindAt,
    reminded: false,
    repeat: repeat ?? null,
    until: until ?? null,
    command,
    // anyone can schedule a command, but only the owner may let it run
    approval: command ? (isOwner ? "approved" : "pending") : undefined,
    createdAt: new Date(),
  });

  if (command && !isOwner)
    notifyOwner(
      sock,
      `🔔 <b>Command awaiting approval</b>\n` +
        `👤 ${msg.pushName || senderJid}\n` +
        `▶️ <code>${text}</code>\n` +
        `⏰ ${formatIST(remindAt)} IST${repeat ? ` · ${repeat}${until ? ` until ${formatDay(until)}` : ""}` : ""}\n` +
        `Approve or reject on the dashboard: Scheduled.`,
    );
  const approvalNote =
    command && !isOwner
      ? "\n⏳ Needs owner approval. You will be told here when it is decided."
      : "";
  const repeatNote = repeat
    ? `\n🔁 Repeats ${repeat}${until ? ` until ${formatDay(until)}` : ""}`
    : "";
  const done = `✅ *${command ? "Command scheduled" : "Reminder set"}!*\n\n${command ? "▶️" : "📝"} _${text}_\n⏰ ${formatIST(remindAt)} IST${repeatNote}${approvalNote}`;
  const actions = [
    { label: "📋 My reminders", cmd: "remind list" },
    { label: "❌ Cancel this", cmd: `remind cancel ${insertedId}` },
  ];
  const reply = buttonReply(
    target ? `${done}\n👤 For @${target.split("@")[0]}` : done,
    actions,
    useButtons,
  );
  return sendMessageWTyping(from, target ? { ...reply, mentions: [target] } : reply, { quoted: msg });
};

export default () => ({
  cmd: ["remind", "reminder"],
  desc: "Set a reminder (start up to 1 week away), with optional repeat and end date. A message that is a bot command (e.g. -epic) runs that command when due. Times are in IST; plain-English times work too.",
  usage:
    "remind <10m|2h|1:30PM|tomorrow 6pm> <message> [repeat daily|weekly [until YYYY-MM-DD]] | remind list | remind cancel <n>",
  example: "remind 10m drink water",
  handler,
});
