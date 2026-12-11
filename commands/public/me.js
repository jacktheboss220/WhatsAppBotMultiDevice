import { createLoginToken } from "../../db/memberLogin.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, senderJid, isGroup } = msgInfoObj;
  const base = String(process.env.HOST_URL || "").replace(/\/+$/, "");
  if (!base)
    return sendMessageWTyping(from, { text: "The member page is not set up (HOST_URL missing)." }, { quoted: msg });

  try {
    const token = await createLoginToken(senderJid);
    // The token is in the URL fragment, so it never reaches server logs and link previewers can't use it up.
    await sendMessageWTyping(senderJid, {
      text:
        `🔐 *Your Eva profile*\n\n${base}/me#t=${token}\n\n` +
        `_Valid for 10 minutes, works once. Don't share it._`,
    });
    if (isGroup) await sendMessageWTyping(from, { text: "📩 Sent your profile link in DM." }, { quoted: msg });
  } catch (err) {
    console.error("[me]", err.message);
    return sendMessageWTyping(from, { text: "❌ Couldn't create your link. Try again." }, { quoted: msg });
  }
};

export default () => ({
  cmd: ["me", "profile"],
  desc: "Get a private link to your stats page, where you can edit your nickname and sticker text.",
  usage: "me",
  handler,
});
