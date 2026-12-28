import snapsave from "snapsave-downloader";
import axios from "axios";
import { fileTypeFromBuffer } from "file-type";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;

  if (args.length === 0) return msgInfoObj.fail("No link given.");
  let urlInstagram = args[0];

  if (
    !(
      urlInstagram.includes("instagram.com/") ||
      urlInstagram.includes("instagram.com/p/") ||
      urlInstagram.includes("instagram.com/reel/") ||
      urlInstagram.includes("instagram.com/tv/")
    )
  )
    return msgInfoObj.fail("Only Instagram video, TV and reel links work.");

  if (urlInstagram.includes("?")) urlInstagram = urlInstagram.split("/?")[0];
  console.log(urlInstagram);

  // ig.fetchPost(urlInsta).then(async (res) => {
  //     if (res.media_count == 1) {
  //         if (res.links[0].type == "video") {
  //             sock.sendMessage(from,
  //                 { video: { url: res.links[0].url } },
  //                 { quoted: msg }
  //             )
  //         } else if (res.links[0].type == "image") {
  //             sock.sendMessage(from,
  //                 { image: { url: res.links[0].url } },
  //                 { quoted: msg }
  //             )
  //         }
  //     } else if (res.media_count > 1) {
  //         for (let i = 0; i < res.media_count; i++) {
  //             await new Promise((resolve) => setTimeout(resolve, 500));
  //             if (res.links[i].type == "video") {
  //                 sock.sendMessage(from,
  //                     { video: { url: res.links[i].url } },
  //                     { quoted: msg }
  //                 )
  //             } else if (res.links[i].type == "image") {
  //                 sock.sendMessage(from,
  //                     { image: { url: res.links[i].url } },
  //                     { quoted: msg }
  //                 )
  //             }
  //         }
  //     }
  // }).catch(() => {
  snapsave(urlInstagram)
    .then(async (res) => {
      // snapsave hands back junk like "https://snapsave.app&dl=1" when it can't read a post
      let data = [...new Set(res.data?.map((item) => item.url))].filter((url) =>
        /^https:\/\/[\w.-]+\//.test(url),
      );
      if (data.length) console.log("insta: using snapsave");
      else data = await apifyUrls(urlInstagram);
      if (data.length) {
        for (let i = 0; i < data.length; i++) {
          // await new Promise((resolve) => setTimeout(resolve, 500));
          const url = data[i];
          const detected = await detectUrlType(url);

          if (detected.detected === "video") {
            await sendMessageWTyping(from, { video: { url: url } }, { quoted: msg });
          } else if (detected.detected === "image") {
            await sendMessageWTyping(from, { image: { url: url } }, { quoted: msg });
          } else {
            await sendMessageWTyping(
              from,
              {
                document: { url: url },
                // detection can fail ({ error }): don't send "file.undefined" with an undefined mimetype
                mimetype: detected.mime || "application/octet-stream",
                fileName: `file.${detected.ext || "bin"}`,
              },
              { quoted: msg },
            );
          }
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      } else {
        msgInfoObj.fail("Nothing found at that link.");
      }
    })
    .catch((err) => {
      console.log(err);
      msgInfoObj.fail("Couldn't download it. The account may be private or the link wrong.");
    });
  // });
};

// Paid fallbacks for posts snapsave can't read, cheapest first. Off unless APIFY_TOKEN is set.
const APIFY_FALLBACKS = [
  {
    actor: "coder2077~social-media-downloader",
    input: (link) => ({ urls: [link] }),
    // albums carry their files in `items` (shape from the actor's readme, not seen live)
    urls: (row) =>
      row?.type === "album"
        ? (row.items ?? []).map((item) => item.download_url ?? item.url)
        : [row?.download_url],
  },
  {
    actor: "data_dino~instagram-reels-downloader",
    input: (link) => ({ links: [link] }),
    // `video_url` is a silent DASH stream; `medias` holds the file with audio, best quality first
    urls: (row) => [row?.medias?.find((m) => m.type !== "video" || m.hasAudio)?.url],
  },
];

async function apifyUrls(link) {
  if (!process.env.APIFY_TOKEN) return [];
  for (const { actor, input, urls } of APIFY_FALLBACKS) {
    try {
      const res = await axios.post(
        `https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items`,
        input(link),
        {
          params: { maxTotalChargeUsd: 0.05 },
          headers: { Authorization: `Bearer ${process.env.APIFY_TOKEN}` },
          timeout: 90000,
        },
      );
      const found = urls(res.data?.[0]).filter(Boolean);
      if (found.length) {
        console.log(`insta: using ${actor}`);
        return found;
      }
      console.log(`insta: ${actor} gave no media`);
    } catch (err) {
      console.log(`insta: ${actor} failed:`, err.message);
    }
  }
  return [];
}

async function detectUrlType(url) {
  try {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      headers: { Range: "bytes=0-16383" },
      timeout: 8000,
    });

    const buffer = Buffer.from(res.data);
    const type = await fileTypeFromBuffer(buffer);

    if (!type) {
      return { type: "unknown", reason: "no magic bytes detected" };
    }

    return {
      ext: type.ext,
      mime: type.mime,
      detected: type.mime.startsWith("image/")
        ? "image"
        : type.mime.startsWith("video/")
          ? "video"
          : "other",
    };
  } catch (err) {
    return { error: err.message };
  }
}

export default () => ({
  cmd: ["insta", "i"],
  desc: "Download an Instagram post from its link.",
  usage: "insta | i <url>",
  example: "insta https://www.instagram.com/reel/abc/",
  quoted: "url",
  handler,
});
