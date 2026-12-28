import { getMemberData } from "../../db/members.js";
import { getGroupData } from "../../db/groupData.js";
import { getGroupRank } from "../../utils/ranks.js";
import { buttonReply } from "../../utils/buttons.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { senderJid, sendMessageWTyping, isGroup, extendedMessageOriginal, useButtons } =
    msgInfoObj;

  const mentions = extendedMessageOriginal?.mentionedJid || [];
  const targetJid = mentions[0] || senderJid;

  const data = await getMemberData(targetJid);
  if (!data) {
    return sendMessageWTyping(
      from,
      { text: "❌ No data found. Send some messages first!" },
      { quoted: msg },
    );
  }

  let count = data.totalmsg || 0;
  let rankLine = "";
  let groupRankLine = "";

  if (isGroup) {
    const members = (await getGroupData(from))?.members || [];
    count = members.find((m) => m.id === targetJid)?.count || 0;

    const sorted = [...members].sort((a, b) => (b.count || 0) - (a.count || 0));
    const pos = sorted.findIndex((m) => m.id === targetJid) + 1;
    if (pos > 0) groupRankLine = `\n🏆 *Group Rank:* #${pos} of ${sorted.length}`;

    const rank = getGroupRank(count, sorted[0]?.count || 0);
    rankLine = `${rank.emoji} *${rank.name}*\n`;
  }

  const name = data.nickname || data.username || targetJid.split("@")[0];
  const text =
    `📊 *${name}*\n` +
    (data.bio ? `_${data.bio}_\n` : "") +
    `━━━━━━━━━━━━━━━━\n` +
    rankLine +
    `💬 *Messages:* ${count.toLocaleString()}` +
    groupRankLine;

  const actions = [
    { label: "📊 My messages", cmd: "mycount" },
    { label: "🔗 My profile page", cmd: "me" },
  ];
  return sendMessageWTyping(from, buttonReply(text, actions, useButtons), { quoted: msg });
};

export default () => ({
  cmd: ["rank", "level", "xp"],
  desc: "Show your rank and XP in this group. Tag someone to see theirs.",
  usage: "rank [@user]",
  example: "rank @user",
  handler,
});
