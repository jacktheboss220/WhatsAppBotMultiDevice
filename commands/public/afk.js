import { member } from "../../db/members.js";
import { MAX_REASON } from "../../utils/afk.js";

const handler = async (sock, msg, from, args, { sendMessageWTyping, senderJid, evv }) => {
  const reason = evv.slice(0, MAX_REASON);
  await member.updateOne({ _id: senderJid }, { $set: { afk: { reason, since: new Date() } } });
  return sendMessageWTyping(
    from,
    { text: `💤 You are now AFK${reason ? `: ${reason}` : ""}. Your next message ends it.` },
    { quoted: msg },
  );
};

export default () => ({
  cmd: ["afk"],
  desc: "Mark yourself away. People who tag or reply to you are told.",
  usage: "afk [reason]",
  example: "afk sleeping",
  handler,
});
