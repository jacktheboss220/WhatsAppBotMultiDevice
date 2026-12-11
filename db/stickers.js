import { Binary, ObjectId } from "mongodb";
import mdClient from "./client.js";

// Rolling buffer of the last KEEP stickers the bot made, shown on the dashboard.
const stickers = mdClient.db("MyBotDataDB").collection("RecentStickers");
// Each sticker is stored whole (up to ~1 MB), so mind the DB quota before raising this.
const KEEP = Number(process.env.STICKER_KEEP) || 50;
// Without it the trim sort loads every ~1 MB doc in memory: "Sort exceeded memory limit".
stickers.createIndex({ createdAt: -1 }).catch(() => {});

// Fire-and-forget: a failure here must never break sticker creation.
export const recordSticker = (webp, cmd, { animated = false, audio = false } = {}) =>
  (async () => {
    const { insertedId } = await stickers.insertOne({
      cmd,
      animated,
      audio,
      size: webp.length,
      createdAt: new Date(),
      data: new Binary(webp),
    });
    const old = await stickers
      .find({}, { projection: { _id: 1 } })
      .sort({ createdAt: -1 })
      .skip(KEEP)
      .toArray();
    if (old.length) await stickers.deleteMany({ _id: { $in: old.map((s) => s._id) } });
    return insertedId;
  })().catch((e) => console.error("[recordSticker]", e.message));

export const listStickers = () =>
  stickers.find({}, { projection: { data: 0 } }).sort({ createdAt: -1 }).limit(KEEP).toArray();

export const getSticker = async (id) => {
  let _id;
  try {
    _id = new ObjectId(id);
  } catch {
    return null;
  }
  const doc = await stickers.findOne({ _id });
  return doc && { ...doc, buffer: doc.data.buffer };
};
