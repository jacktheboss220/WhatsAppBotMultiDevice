import axios from "axios";
import { buttonReply } from "../../../utils/buttons.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, useButtons } = msgInfoObj;

  let url = "https://zenquotes.io/api/random";
  try {
    const res = await axios(url, { timeout: 8000 });
    const { q, a } = res.data[0];
    sendMessageWTyping(
      from,
      buttonReply(`✨ *Quote of the Day*\n\n_"${q}"_\n\n— *${a}*`, [{ label: "✨ Another", cmd: "quote" }], useButtons),
      { quoted: msg },
    );
  } catch (err) {
    console.error("quote error:", err);
    msgInfoObj.fail("Couldn't get a quote. Try again.");
  }
};

export default () => ({
  cmd: ["quote"],
  desc: "Get a random quote.",
  usage: "quote",
  handler,
});
