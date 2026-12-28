import { group } from "../../../db/groupData.js";

const more = String.fromCharCode(8206);
const readMore = more.repeat(4001);

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, senderJid, extendedMessageOriginal } = msgInfoObj;

  const taggedJid = extendedMessageOriginal?.participant;
  const filter = {
    "members.id": taggedJid || senderJid,
  };
  group
    .find(filter)
    .toArray()
    .then((res) => {
      if (res.length) {
        let mess = "",
          userName = "",
          totalMessageCount = 0;
        res.sort((a, b) => {
          return (
            b.members.find(
              (member) => member.id === taggedJid || (!taggedJid && member.id === senderJid),
            ).count -
            a.members.find(
              (member) => member.id === taggedJid || (!taggedJid && member.id === senderJid),
            ).count
          );
        });
        res.forEach((grp) => {
          let data = grp.members.filter((member) => {
            return member.id === taggedJid || (!taggedJid && member.id === senderJid);
          });
          userName = data[0].name;
          totalMessageCount += data[0].count;
          mess += `${res.indexOf(grp) + 1}. ${grp.grpName} — *${data[0].count}*\n`;
        });
        sendMessageWTyping(
          from,
          {
            text: `📊 *${userName}* — messages in all groups\n💬 Total: *${totalMessageCount}* across ${res.length} group${res.length === 1 ? "" : "s"}\n\n${readMore}\n${mess.trim()}`,
          },
          { quoted: msg },
        );
      } else {
        sendMessageWTyping(from, { text: "❌ No data found." }, { quoted: msg });
      }
    })
    .catch((err) => {
      console.error(err);
      sendMessageWTyping(from, { text: "❌ No data found." }, { quoted: msg });
    });
};

export default () => ({
  cmd: ["totalg"],
  desc: "Show your message count across all groups.",
  usage: "totalg | reply to a message to get message count of that member",
  handler,
});
