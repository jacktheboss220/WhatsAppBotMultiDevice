import nodeWebpmux from "node-webpmux";
const { Image: WebpImage } = nodeWebpmux;

// Pure-JS exif writer: works on animated WebP, where wa-sticker-formatter's webpmux fails.
export async function addExifNodeWebpmux(buffer, pack, author) {
  const json = JSON.stringify({
    "sticker-pack-id": `${pack || ""}${author || ""}`.replace(/\s/g, ""),
    "sticker-pack-name": pack || "",
    "sticker-pack-publisher": author || "",
    "android-app-store-link": "",
    "ios-app-store-link": "",
  });
  const jsonBytes = Buffer.from(json, "utf-8");
  // TIFF header + 1 IFD entry (tag 0x4157, type UNDEFINED, offset 0x16)
  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  header.writeUIntLE(jsonBytes.length, 14, 4);
  const exif = Buffer.concat([header, jsonBytes]);

  const img = new WebpImage();
  await img.load(buffer);
  img.exif = exif;
  return await img.save(null); // returns Buffer, no disk I/O
}
