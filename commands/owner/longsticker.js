import { downloadMediaMessage, generateMessageIDV2, normalizeMessageContent } from "baileys";
import { readFile, writeFile } from "fs/promises";
import memoryManager from "../../utils/memory.js";
import { addExifNodeWebpmux } from "../../utils/stickerExif.js";
import { probe, sendAudioSticker, toOpus, toWebp } from "../../utils/audioSticker.js";

const MAX_PART = 30; // same cap as `-as`
const MAX_SOURCE_SECONDS = 300;

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, extendedMessageOriginal: ctx } = msgInfoObj;
  const reply = (text) => sendMessageWTyping(from, { text }, { quoted: msg });
  // One progress message, edited in place for the final status (or error).
  let status;
  const progress = (text) => {
    if (status) return sendMessageWTyping(from, { text, edit: status });
    status = { remoteJid: from, fromMe: true, id: generateMessageIDV2(sock.user?.id) };
    return sendMessageWTyping(from, { text }, { quoted: msg, messageId: status.id });
  };

  const target = ctx?.quotedMessage ? { ...msg, message: ctx.quotedMessage } : msg;
  const video = normalizeMessageContent(target.message)?.videoMessage;
  if (!video || video.gifPlayback) {
    return reply(
      "🎞️ Reply `-longsticker` to a *video with sound* (max 5 min). `-longsticker 30` sets part length (1-30s, default 30). `crop` fills the square; add top/bottom/left/right to anchor.",
    );
  }
  if (video.seconds > MAX_SOURCE_SECONDS)
    return reply(`❌ Video longer than ${MAX_SOURCE_SECONDS}s.`);

  const part = Math.min(MAX_PART, +args.find((a) => /^\d{1,2}$/.test(a)) || 30); // 30s webp often exceeds the upload cap
  const FOCAL = ["top", "bottom", "left", "right", "center"];
  const crop =
    FOCAL.find((f) => args.includes(f)) ||
    (args.includes("crop") || args.includes("c") ? "center" : null);
  const input = memoryManager.generateTempFileName(".mp4");
  const ogg = memoryManager.generateTempFileName(".ogg");
  let webp;

  try {
    const buffer = await downloadMediaMessage(
      target,
      "buffer",
      {},
      { reuploadRequest: sock.updateMediaMessage },
    );
    if (!buffer?.length) throw new Error("download failed");
    await writeFile(input, buffer);

    const { duration, hasAudio } = await probe(input);
    if (!hasAudio) return reply("❌ This video has no sound.");
    if (duration > MAX_SOURCE_SECONDS) return reply(`❌ Video longer than ${MAX_SOURCE_SECONDS}s.`);

    const total = Math.floor((Math.max(duration, 1) - 1) / part) + 1; // parts of >= 1s
    await progress(`🎞️ Sending ${total} part${total > 1 ? "s" : ""}...`);
    for (let i = 0; i < total; i++) {
      const start = i * part;
      const seconds = Math.min(part, duration - start);
      if (seconds < 1) break; // sub-second tail is not worth a sticker
      [webp] = await Promise.all([
        toWebp(input, seconds, crop, start),
        toOpus(input, ogg, seconds, false, start),
      ]);
      await sendAudioSticker(sock, from, {
        webp: await addExifNodeWebpmux(await readFile(webp), "eva", `part ${i + 1}/${total}`),
        ogg: await readFile(ogg),
        animated: true,
      });
      memoryManager.safeUnlink(webp);
      webp = null;
    }
    await progress(`✅ Sent all ${total} part${total > 1 ? "s" : ""}.`);
  } catch (err) {
    console.error("[LONG-STICKER ERR]", err);
    return progress(`❌ ${err.message}`);
  } finally {
    [input, ogg, webp].forEach((p) => p && memoryManager.safeUnlink(p));
  }
};

export default () => ({
  cmd: ["longsticker", "lsticker", "las"],
  desc: "Split a video (max 5 min) with sound into a series of sound stickers.",
  usage: "longsticker [1-30] (reply to a video with sound)",
  handler,
});
