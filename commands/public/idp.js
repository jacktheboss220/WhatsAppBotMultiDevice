import axios from "axios";

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;
  if (!args[0] || args[0].includes("http"))
    return msgInfoObj.fail("No username given.");
  let prof = args[0];

  const headers = {
    "User-Agent": "iphone_ua",
    "x-ig-app-id": "936619743392459",
  };
  if (process.env.INSTAGRAM_COOKIE) headers.Cookie = process.env.INSTAGRAM_COOKIE;

  let config = {
    method: "get",
    maxBodyLength: Infinity,
    url: `https://i.instagram.com/api/v1/users/web_profile_info/?username=${prof}`,
    headers,
    timeout: 8000,
  };

  axios
    .request(config)
    .then((res) => {
      if (res.data.status === "ok") {
        sendMessageWTyping(
          from,
          {
            image: { url: res.data.data.user.profile_pic_url_hd },
            caption: `📸 *@${prof}* — profile picture`,
          },
          { quoted: msg },
        );
      } else {
        msgInfoObj.fail(`No profile found for *${prof}*.`);
      }
    })
    .catch(async () => {
      msgInfoObj.fail("Couldn't get the profile picture. Try again.");
    });
};

export default () => ({
  cmd: ["idp", "dp"],
  desc: "Get an Instagram profile picture from a username.",
  usage: "idp | dp <username>",
  example: "dp instagram_username",
  handler,
});
