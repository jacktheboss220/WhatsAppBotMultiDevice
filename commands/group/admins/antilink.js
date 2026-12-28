import { group } from "../../../db/groupData.js";

const FIELD = { antilink: "isAntiLinkOn", antispam: "isAntiSpamOn" };

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { command, groupAdmins, botNumber, sendMessageWTyping } = msgInfoObj;
  const state = args[0]?.toLowerCase();
  if (!["on", "off"].includes(state))
    return sendMessageWTyping(
      from,
      { text: `❌ Use *${command} on* or *${command} off*` },
      { quoted: msg },
    );

  await group.updateOne({ _id: from }, { $set: { [FIELD[command]]: state === "on" } });
  const botIsAdmin = botNumber.some((b) => groupAdmins.includes(b));
  sendMessageWTyping(
    from,
    {
      text:
        `${state === "on" ? "✅" : "❌"} *${command}* turned *${state}*.` +
        (state === "on" && !botIsAdmin ? "\n⚠️ Make me an admin, or I can't delete messages." : ""),
    },
    { quoted: msg },
  );
};

export default () => ({
  cmd: ["antilink", "antispam"],
  desc: "antilink: delete WhatsApp group/channel invite links. antispam: delete message floods. Admins are exempt.",
  usage: "antilink on|off | antispam on|off",
  handler,
});
