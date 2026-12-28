import { getGroupData } from "../../db/groupData.js";
import { RANK_FIXED, GROUP_SHARE } from "../../utils/ranks.js";

const handler = async (sock, msg, from, args, { sendMessageWTyping, isGroup }) => {
  const members = (isGroup && (await getGroupData(from))?.members) || [];
  const top = Math.max(0, ...members.map((m) => m.count || 0));
  const floor = RANK_FIXED[1].msgs;

  const lines = RANK_FIXED.map((r, i) => {
    let need = "";
    if (i === 0) need = `under ${floor} messages`;
    else if (i === RANK_FIXED.length - 1) need = "group's top member";
    else if (i === 1) need = `${floor}+ messages`;
    else need = `${GROUP_SHARE[i] * 100}% of top`;
    // real message count for this group, never below the floor
    if (i > 1 && top >= floor) {
      need += ` (${Math.max(floor, Math.ceil(GROUP_SHARE[i] * top)).toLocaleString()}+)`;
    }
    return `${r.emoji} *${r.name}* — ${need}`;
  });

  return sendMessageWTyping(from, { text: `🏅 *Ranks*\n\n${lines.join("\n")}` }, { quoted: msg });
};

export default () => ({
  cmd: ["ranks"],
  desc: "List all ranks and what each one needs in this group.",
  usage: "ranks",
  handler,
});
