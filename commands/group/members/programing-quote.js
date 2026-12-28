import axios from "axios";
import { buttonReply } from "../../../utils/buttons.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, useButtons } = msgInfoObj;
  const proURl = "https://programming-quotesapi.vercel.app/api/random";
  await axios(proURl, { timeout: 8000 })
    .then((res) => {
      let mess = `💻 *Programming Quote*\n\n_"${res.data.quote}"_\n\n— *${res.data.author}*`;
      sendMessageWTyping(
        from,
        buttonReply(mess, [{ label: "💻 Another", cmd: "proquote" }], useButtons),
        { quoted: msg },
      );
    })
    .catch((err) => {
      console.error(err);
      sendMessageWTyping(from, { text: "❌ Something went wrong. Try again." }, { quoted: msg });
      console.log(err);
    });
};

export default () => ({
  cmd: ["proquote", "pqoute"],
  desc: "Get a random programming quote.",
  usage: "proquote",
  handler,
});
