import { confirmFirst } from "../../utils/actions.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, senderJid, useButtons } = msgInfoObj;
  const leave = async () => {
    try {
      await sock.groupLeave(from);
    } catch {
      console.log("Error");
    }
  };
  return confirmFirst({
    useButtons,
    sendMessageWTyping,
    from,
    msg,
    senderJid,
    text: "⚠️ Make the bot leave this group?",
    run: leave,
  });
};

export default () => ({
  cmd: ["removebot"],
  desc: "Make the bot leave this group.",
  usage: "removebot",
  handler,
});
