// WhatsApp "sound stickers": a sticker with an audio clip. Baileys 7.2.2 sends them natively ({ sticker, sound }).
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { stat } from "fs/promises";
import ffmpeg from "fluent-ffmpeg";
import { proto } from "baileys";
import memoryManager from "./memory.js";
import { recordSticker } from "../db/stickers.js";

const { Message } = proto;

// Sticker fileSha256 -> its AudioMessage, in case a quote of the sticker arrives without the audio.
const audioBySha = new Map();
const shaKey = (sticker) => Buffer.from(sticker?.fileSha256 || []).toString("base64");
const remember = (sticker) => {
  if (!sticker.fileSha256?.length) return;
  audioBySha.set(shaKey(sticker), sticker.audioMessage);
  if (audioBySha.size > 500) audioBySha.delete(audioBySha.keys().next().value);
};
export const audioOf = (sticker) => sticker?.audioMessage || audioBySha.get(shaKey(sticker));

// Remember the audio of every sound sticker we decode, for quotes that arrive without it.
const decodeSticker = Message.StickerMessage.decode;
Message.StickerMessage.decode = (...args) => {
  const m = decodeSticker(...args);
  if (m.audioMessage) remember(m);
  return m;
};

let ffmpegPath = process.env.FFMPEG_PATH;
if (!ffmpegPath) {
  try {
    const { default: ffmpegStatic } = await import("ffmpeg-static");
    ffmpegPath = ffmpegStatic && existsSync(ffmpegStatic) ? ffmpegStatic : "ffmpeg";
  } catch {
    ffmpegPath = "ffmpeg";
  }
}
ffmpeg.setFfmpegPath(ffmpegPath);

const run = (cmd, out) => new Promise((resolve, reject) => cmd.on("end", resolve).on("error", reject).save(out));

// No ffprobe ships with ffmpeg-static, so read `ffmpeg -i` stderr (exits 1 by design).
export async function probe(file) {
  const { stderr } = await promisify(execFile)(ffmpegPath, ["-hide_banner", "-i", file]).catch((e) => e);
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr || "");
  return {
    duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0,
    hasAudio: /Stream #.*Audio:/.test(stderr || ""),
  };
}

// Mean loudness in dB via volumedetect (null if it cannot be read).
async function meanVolume(file) {
  const { stderr } = await promisify(execFile)(ffmpegPath, ["-hide_banner", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"]).catch((e) => e);
  const m = /mean_volume: (-?[\d.]+) dB/.exec(stderr || "");
  return m ? +m[1] : null;
}

// `boost`: lift the mean level to about -12 dB whatever the source (at least +6 dB, at most +30 dB),
// after a light compressor so peaks don't eat the headroom; the limiter stops clipping.
async function boostFilters(input) {
  const mean = await meanVolume(input);
  const gain = Math.min(30, Math.max(6, -12 - (mean ?? -25)));
  return ["acompressor=threshold=0.25:ratio=3:attack=5:release=100", `volume=${gain.toFixed(1)}dB`, "alimiter=limit=0.95:level=disabled"];
}

// Phones show the sticker but can't play the audio without these opus flags (zapota, phone-tested).
export const toOpus = async (input, out, seconds, boost, start = 0) =>
  run(
    ffmpeg(input)
      .seekInput(start)
      .noVideo()
      .audioFilters(boost ? await boostFilters(input) : [])
      .outputOptions([
        "-t", String(seconds),
        "-c:a", "libopus", "-b:a", "64k", "-ac", "1", "-ar", "48000",
        "-vbr", "on", "-compression_level", "5", "-frame_duration", "20",
        "-avoid_negative_ts", "make_zero",
      ])
      .toFormat("ogg"),
    out,
  );

// Upload fails with HTTP 413 above ~1 MB, so step quality/fps down until it fits.
const MAX_WEBP = 900 * 1024;
const STEPS = [
  { q: 60, fps: 15 },
  { q: 40, fps: 12 },
  { q: 25, fps: 10 },
  { q: 15, fps: 8 },
  { q: 10, fps: 6 },
  { q: 5, fps: 5 },
];
// Letterbox to 512x512 with transparent bars (no black border).
const FIT =
  "scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p";

// Square crop that fills the sticker, anchored like sticker.js (top/bottom/left/right/center).
const cropFilter = (pos) => {
  const side = "min(iw\\,ih)";
  const x = { left: "0", right: "iw-min(iw\\,ih)" }[pos] ?? "(iw-min(iw\\,ih))/2";
  const y = { top: "0", bottom: "ih-min(iw\\,ih)" }[pos] ?? "(ih-min(iw\\,ih))/2";
  return `crop=${side}:${side}:${x}:${y},scale=512:512,format=yuv420p`;
};

// Each libwebp encode uses ~1 core, so every quality step runs at once (dedicated 6-core box) and the
// best one that fits wins. At most MAX_JOBS stickers encode together so the bot itself keeps a core free.
const MAX_JOBS = 2;
let activeJobs = 0;
const waiting = [];
async function limited(fn) {
  while (activeJobs >= MAX_JOBS) await new Promise((resolve) => waiting.push(resolve));
  activeJobs++;
  try {
    return await fn();
  } finally {
    activeJobs--;
    waiting.shift()?.();
  }
}

// `crop` is a focal position to fill the square; otherwise letterbox.
export const toWebp = (input, seconds, crop, start = 0) =>
  limited(async () => {
    const results = await Promise.allSettled(
      STEPS.map(async ({ q, fps }) => {
        const t0 = Date.now();
        const out = memoryManager.generateTempFileName(".webp");
        await run(
          ffmpeg(input)
            .seekInput(start)
            .videoFilters(`fps=${fps},${crop ? cropFilter(crop) : FIT}`)
            .outputOptions(["-vcodec", "libwebp", "-lossless", "0", "-q:v", String(q), "-an", "-preset", "default", "-loop", "0", "-t", String(seconds)])
            .toFormat("webp"),
          out,
        );
        const { size } = await stat(out);
        console.log(`[AUDIO-STICKER] webp q${q}/fps${fps}: ${size}B in ${Date.now() - t0}ms`);
        return { out, size };
      }),
    );
    const done = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
    // STEPS runs best quality first, so the first one that fits is the best one.
    const best = done.find((d) => d.size <= MAX_WEBP);
    done.forEach((d) => d !== best && memoryManager.safeUnlink(d.out));
    if (best) return best.out;
    if (!done.length) throw results[0].reason;
    throw new Error("Sticker too big even at lowest quality. Use a shorter length, e.g. `*as 10`.");
  });

export async function sendAudioSticker(sock, jid, { webp, ogg, animated, quoted }) {
  const sent = await sock.sendMessage(
    jid,
    { sticker: webp, sound: ogg, isAnimated: animated, width: 512, height: 512 },
    { quoted },
  );
  // our own sends are never decoded, so steal needs them cached here
  const sticker = sent?.message?.audioStickerMessage?.message?.stickerMessage;
  if (sticker) remember(sticker);
  recordSticker(webp, "audiosticker", { animated, audio: true });
}
