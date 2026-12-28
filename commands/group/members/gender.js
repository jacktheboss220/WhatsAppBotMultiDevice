import axios from "axios";

const getGender = async (name) => {
  let url = "https://api.genderize.io/?name=" + name;
  let { data } = await axios.get(url, { timeout: 8000 });
  if (!data.gender) return Promise.reject("No data for that name. Try a first name.");
  const genderEmoji = data.gender === "male" ? "👦" : "👧";
  let genderText = `${genderEmoji} *${data.name}* is likely *${data.gender}*\n📊 Probability: *${Math.round(data.probability * 100)}%*`;
  return new Promise((resolve, reject) => {
    if (genderText != "") resolve(genderText);
    else reject("No data for that name. Try a first name.");
  });
};

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;

  if (args.length == 0)
    return msgInfoObj.fail("No name given.");

  if (args[0].includes("@"))
    return msgInfoObj.fail("Type the name, don't tag.");

  getGender(args[0])
    .then((message) => {
      sendMessageWTyping(from, { text: message }, { quoted: msg });
    })
    .catch((error) => {
      sendMessageWTyping(
        from,
        {
          text:
            typeof error === "string" ? `❌ ${error}` : "❌ Couldn't look that name up. Try again.",
        },
        { quoted: msg },
      );
      console.log(error);
    });
};

export default () => ({
  cmd: ["gender"],
  desc: "Guess the gender of a name, or of the replied message's sender.",
  usage: "gender <name> | reply to a message.",
  example: "gender Eva | gender Name | gender @user",
  handler,
});
