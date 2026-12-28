import { getMemberData } from "../../db/members.js";
import { downloadContentFromMessage, normalizeMessageContent } from "baileys";
import { addExifNodeWebpmux } from "../../utils/stickerExif.js";
import { audioOf, sendAudioSticker } from "../../utils/audioSticker.js";
import { recordSticker } from "../../db/stickers.js";

const download = async (node, type) => {
  const chunks = [];
  for await (const chunk of await downloadContentFromMessage(node, type)) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { evv, sendMessageWTyping, senderJid, command, extendedMessageOriginal } = msgInfoObj;

  // A sound sticker is wrapped in audioStickerMessage; a normal one is a plain stickerMessage.
  const quoted = normalizeMessageContent(extendedMessageOriginal?.quotedMessage);
  const sticker = quoted?.stickerMessage || quoted?.audioStickerMessage?.message?.stickerMessage;
  if (!sticker) return msgInfoObj.fail("Reply to a sticker.");

  const memberData = await getMemberData(senderJid);
  const text = args.join(" ");
  const packOrAuthor = args.includes("pack") || args.includes("author");
  const pack = text.split("pack ")[1]?.split("author")[0].trim() || "eva";
  const author = text.split("author ")[1]?.split("pack")[0].trim() || "jacktheboss220";
  const custom = memberData?.customStealText;

  // stealn = no pack/author
  const finalPack = command === "stealn" ? "" : packOrAuthor ? pack : evv || custom || "eva";
  const finalAuthor =
    command === "stealn"
      ? ""
      : packOrAuthor
        ? author
        : evv
          ? ""
          : custom
            ? undefined
            : "jacktheboss220";

  try {
    const webp = await addExifNodeWebpmux(
      await download(sticker, "sticker"),
      finalPack,
      finalAuthor,
    );

    const audio = audioOf(sticker);
    if (audio) {
      try {
        return await sendAudioSticker(sock, from, {
          webp,
          ogg: await download(audio, "audio"),
          animated: !!sticker.isAnimated,
          quoted: msg,
        });
      } catch (err) {
        // audio expired or upload failed: still hand over the picture
        console.error("[STEAL] audio failed, sending plain sticker:", err.message);
      }
    }
    await sendMessageWTyping(from, { sticker: webp }, { quoted: msg });
    recordSticker(webp, "steal", { animated: !!sticker.isAnimated });
  } catch (err) {
    console.error("[STEAL ERR]", err);
    await msgInfoObj.fail("Couldn't take that sticker. Try again.");
  }
};

export default () => ({
  cmd: ["steal", "stealn"],
  desc: "Copy a sticker (sound stickers keep their sound) into your own pack, with a custom or default pack and author name.",
  usage: "steal | stealn | steal pack <name> author <name>",
  example: "steal pack MyPack author Me",
  handler,
});
