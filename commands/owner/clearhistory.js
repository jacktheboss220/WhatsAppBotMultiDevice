import { group } from "../../db/groupData.js";
import { confirmFirst } from "../../utils/actions.js";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, isGroup, senderJid, useButtons } = msgInfoObj;

  if (!isGroup) {
    return sendMessageWTyping(
      from,
      { text: "```This command is only for groups!```" },
      { quoted: msg },
    );
  }

  const clear = async () => {
  try {
    // Clear the chat history for this group
    await group.updateOne({ _id: from }, { $set: { chatHistory: [] } });

    return sendMessageWTyping(
      from,
      { text: "✅ Eva's conversation history has been cleared for this group!" },
      { quoted: msg },
    );
  } catch (err) {
    console.error(err);
    return sendMessageWTyping(
      from,
      { text: "❌ Failed to clear history. Please try again." },
      { quoted: msg },
    );
  }
  };

  return confirmFirst({
    useButtons,
    sendMessageWTyping,
    from,
    msg,
    senderJid,
    text: "⚠️ Clear Eva's chat memory for this group?",
    run: clear,
  });
};

export default () => ({
  cmd: ["clearhistory", "cleareva", "reseteva", "forgeteva"],
  desc: "Clear Eva's chat memory for this group.",
  usage: "clearhistory",
  handler,
});
