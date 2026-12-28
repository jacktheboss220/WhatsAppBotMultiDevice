import { takeAction } from "../../utils/actions.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, senderJid } = msgInfoObj;
  const { run, error } = takeAction(args[0], senderJid);
  if (error)
    return sendMessageWTyping(
      from,
      { text: error === "notyours" ? "❌ Those buttons are not yours." : "⌛ Those buttons expired. Run the command again." },
      { quoted: msg },
    );
  return run();
};

export default () => ({
  cmd: ["act"],
  desc: "Runs a tapped button. Not meant to be typed.",
  usage: "act <token>",
  hidden: true,
  handler,
});
