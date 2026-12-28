import { member } from "../db/members.js";
import { getGroupData } from "../db/groupData.js";

const MAX_REASON = 100;
const MAX_NOTICES = 5;

const ago = (since) => {
  const min = Math.floor((Date.now() - new Date(since)) / 60000);
  if (min < 1) return "moments";
  if (min < 60) return `${min}m`;
  return min < 1440 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${Math.floor(min / 1440)}d`;
};

// Runs on every counted message: ends the sender's AFK, and says who among the tagged is away.
// `doc` is the sender's member document, already loaded by the message counter.
const handleAfk = async ({ doc, from, senderId, mentioned, keepAfk, send }) => {
  const back = doc?.afk && !keepAfk;
  if (back) await member.updateOne({ _id: senderId }, { $unset: { afk: "" } });

  const tagged = [...new Set(mentioned.filter((j) => j && j !== senderId))];
  const away = tagged.length
    ? await member
        .find({ _id: { $in: tagged }, afk: { $exists: true } })
        .limit(MAX_NOTICES)
        .toArray()
    : [];
  if (!back && !away.length) return;
  if (from.endsWith("@g.us") && !(await getGroupData(from))?.isBotOn) return;

  const lines = away.map(
    (m) =>
      `💤 @${m._id.split("@")[0]} is AFK (${ago(m.afk.since)})` +
      (m.afk.reason ? `: ${m.afk.reason}` : ""),
  );
  if (back) lines.unshift(`👋 Welcome back @${senderId.split("@")[0]}, away ${ago(doc.afk.since)}.`);
  await send(from, {
    text: lines.join("\n"),
    mentions: [...away.map((m) => m._id), ...(back ? [senderId] : [])],
  });
};

export { handleAfk, ago, MAX_REASON };
