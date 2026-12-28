const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, evv } = msgInfoObj;
  if (!args[0]) return sendMessageWTyping(from, { text: "Provide name." }, { quoted: msg });
  try {
    await sock.groupUpdateSubject(from, evv);
  } catch (err) {
    console.error(err);
    sendMessageWTyping(from, { text: "❌ Something went wrong. Try again." }, { quoted: msg });
  }
};

export default () => ({
  cmd: ["setname", "setsubject"],
  desc: "Change the group name.",
  usage: "setname <name>",
  handler,
});
