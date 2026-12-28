import axios from "axios";
import { buttonReply } from "../../../utils/buttons.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, useButtons } = msgInfoObj;
  try {
    const res = await axios(`https://api.adviceslip.com/advice`, { timeout: 8000 });
    sendMessageWTyping(
      from,
      buttonReply(`💭 *Advice*\n\n_${res.data.slip.advice}_`, [{ label: "💭 Another", cmd: "advice" }], useButtons),
      { quoted: msg },
    );
  } catch (error) {
    console.error("Error in axios request:", error);
    sendMessageWTyping(from, { text: "❌ Couldn't get advice. Try again." }, { quoted: msg });
  }
};

export default () => ({
  cmd: ["advice"],
  desc: "Get a random piece of advice.",
  usage: "advice",
  handler,
});
