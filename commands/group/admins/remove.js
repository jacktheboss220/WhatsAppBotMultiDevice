import { isPrivileged } from "../../../utils/roles.js";
import { confirmFirst } from "../../../utils/actions.js";
import { extractPhoneNumber } from "../../../utils/lid.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const {
    groupAdmins,
    sendMessageWTyping,
    groupMetadata,
    botNumber,
    extendedMessageOriginal,
    senderJid,
    useButtons,
    confirmed, // set when a button already asked (warn -> Remove user)
  } = msgInfoObj;
  // return sendMessageWTyping(
  //     from,
  //     { text: "```❌ The admin commands are blocked for sometime to avoid ban on whatsapp!```" },
  //     { quoted: msg }
  // );

  if (!groupAdmins.includes(botNumber[0]) && !groupAdmins.includes(botNumber[1])) {
    return sendMessageWTyping(from, { text: `❌ I'm not admin here` }, { quoted: msg });
  }

  if (!extendedMessageOriginal) {
    return sendMessageWTyping(from, { text: `*Mention or tag member.*` }, { quoted: msg });
  }

  const taggedJid =
    extendedMessageOriginal.participant || extendedMessageOriginal.mentionedJid?.[0];
  if (!taggedJid) {
    return sendMessageWTyping(from, { text: `*Mention or tag member.*` }, { quoted: msg });
  }

  if (
    taggedJid === groupMetadata.owner ||
    botNumber.includes(taggedJid) ||
    groupAdmins.includes(taggedJid) ||
    (await isPrivileged(sock, taggedJid))
  ) {
    return sendMessageWTyping(
      from,
      { text: `❌ *Can't remove Bot/Owner/Moderator/admin*` },
      { quoted: msg },
    );
  }

  const doRemove = async () => {
  try {
    await sock
      .groupParticipantsUpdate(from, [taggedJid], "remove")
      .then(() => {
        sendMessageWTyping(from, { text: `✅ *Removed*` }, { quoted: msg });
      })
      .catch((err) => {
        console.log(err);
      });
  } catch (err) {
    sendMessageWTyping(from, { text: "❌ Something went wrong. Try again." }, { quoted: msg });
    console.log(err);
  }
  };

  return confirmFirst({
    useButtons: useButtons && !confirmed,
    sendMessageWTyping,
    from,
    msg,
    senderJid,
    text: `⚠️ Remove @${extractPhoneNumber(taggedJid)} from this group?`,
    extra: { mentions: [taggedJid] },
    run: doRemove,
  });
};

export default () => ({
  cmd: ["remove", "kick", "ban"],
  desc: "Remove a member from the group. Tag them or reply to their message.",
  usage: "remove @mention | reply",
  handler,
});
