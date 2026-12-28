import axios from "axios";
import { buttonReply } from "../../../utils/buttons.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, useButtons } = msgInfoObj;
  const factURL = "https://nekos.life/api/v2/fact";
  try {
    await axios(factURL, { timeout: 8000 }).then((res) => {
      sendMessageWTyping(
        from,
        buttonReply(`💡 *Random Fact*\n\n${res.data.fact}`, [{ label: "💡 Another", cmd: "fact" }], useButtons),
        { quoted: msg },
      );
    });
  } catch (err) {
    console.error(err);
    sendMessageWTyping(from, { text: "❌ Something went wrong. Try again." }, { quoted: msg });
    console.log(err);
  }
};

export default () => ({
  cmd: ["fact"],
  desc: "Get a random fun fact.",
  usage: "fact",
  handler,
});
