import axiox from "axios";
import jsdom from "jsdom";
// import { getMemberData, member } from "../../db/members.js";

const { JSDOM } = jsdom;

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;
  // const limit = await getMemberData(senderJid);

  if (!args[0] || !args[0].includes("reddit.com/r"))
    return msgInfoObj.fail("No post link given.");
  console.log(args[0]);
  // if (!isGroup) {
  // 	if (limit.dmLimit <= 0) {
  // 		return sendMessageWTyping(
  // 			from,
  // 			{ text: "You have used your monthly limit.\nWait for next month." },
  // 			{ quoted: msg }
  // 		);
  // 	}
  // 	member.updateOne({ _id: senderJid }, { $inc: { dmLimit: -1 } });
  // }
  await axiox("https://redditsave.com/info?url=" + args[0], { timeout: 10000 })
    .then((res) => {
      const dom = new JSDOM(res.data);
      try {
        const down = dom.window.document
          .getElementsByClassName("downloadbutton")[0]
          ?.getAttribute("href");
        if (down.endsWith("png") || down.endsWith("jpg") || down.endsWith("jpeg")) {
          sendMessageWTyping(
            from,
            {
              image: { url: down },
            },
            { quoted: msg },
          );
        } else if (down.endsWith("fallback")) {
          sendMessageWTyping(
            from,
            {
              video: { url: down },
            },
            { quoted: msg },
          );
        } else {
          sendMessageWTyping(
            from,
            {
              text: `Can't download gif for now wait for the update`,
            },
            { quoted: msg },
          );
        }
      } catch {
        msgInfoObj.fail("No post found at that link.");
      }
    })
    .catch((err) => {
      msgInfoObj.fail("Couldn't download that post. Check the link.");
      console.log(err);
    });
};

export default () => ({
  cmd: ["reddit"],
  desc: "Download a Reddit post from its link.",
  usage: "reddit | post link",
  quoted: "url",
  handler,
});
