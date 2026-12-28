import { snapsave } from "snapsave-media-downloader";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;

  const tweetUrl = args[0]?.split("?")[0];
  if (!tweetUrl || !/^https?:\/\/(www\.|mobile\.)?(twitter|x)\.com\//i.test(tweetUrl))
    return msgInfoObj.fail("No post link given.");

  try {
    const res = await snapsave(tweetUrl);
    const media = res?.success ? res.data?.media || [] : [];
    // render.php links are not direct files; skip them unless nothing else exists
    const direct = media.filter((m) => !m.shouldRender && !m.url?.includes("render.php"));
    const items = direct.length ? direct : media;
    if (!items.length)
      return msgInfoObj.fail("No media found. The post may be private.");

    const videos = items.filter((m) => m.type === "video");
    // snapsave lists several resolutions per video: send only the first (highest) one
    const toSend = videos.length ? [videos[0], ...items.filter((m) => m.type === "image")] : items;

    for (const { url, type } of toSend) {
      await sendMessageWTyping(from, type === "video" ? { video: { url } } : { image: { url } }, {
        quoted: msg,
      });
    }
  } catch (error) {
    console.error("Error fetching tweet:", error);
    msgInfoObj.fail("Download failed. Check the link.");
  }
};

export default () => ({
  cmd: ["twitter", "tw", "x"],
  desc: "Download video/images from a Twitter/X post link.",
  usage: "twitter <tweet url>",
  example: "twitter https://x.com/user/status/123",
  needsArgs: true,
  quoted: "url",
  handler,
});
