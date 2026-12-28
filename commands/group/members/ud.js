import ud from "urban-dictionary";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;
  if (!args[0])
    return msgInfoObj.fail("No word given.");
  try {
    let result = await ud.define(args[0]);
    let term = result[0].word;
    let def = result[0].definition;
    let example = result[0].example;
    sendMessageWTyping(
      from,
      {
        text: `📖 *Urban Dictionary*\n\n🏷️ *Term:* ${term}\n\n📝 *Definition:*\n${def}\n\n💬 *Example:*\n_${example}_`,
      },
      { quoted: msg },
    );
  } catch (err) {
    console.error(err);
    msgInfoObj.fail("Couldn't find that on Urban Dictionary.");
  }
};

export default () => ({
  cmd: ["ud", "urban"],
  desc: "Get the Urban Dictionary meaning of a word.",
  usage: "ud <word>",
  example: "ud simp | ud rizz | ud girl",
  quoted: "text",
  handler,
});
