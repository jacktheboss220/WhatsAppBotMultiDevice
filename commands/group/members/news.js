import inshorts from "inshorts-api";
import { listReply } from "../../../utils/buttons.js";
const readMore = String.fromCharCode(8206).repeat(4000);

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { prefix, command, sendMessageWTyping, useButtons } = msgInfoObj;

  let arr = [
    "national",
    "business",
    "sports",
    "world",
    "politics",
    "technology",
    "startup",
    "entertainment",
    "miscellaneous",
    "hatke",
    "science",
    "automobile",
  ];

  if (command == "categories") {
    const text = `📋 *News Categories*\n\n${arr.map((e, i) => `${i + 1}. ${e.charAt(0).toUpperCase() + e.slice(1)}`).join("\n")}\n\n_Usage: news <category>_`;
    // a list holds 10 rows: "miscellaneous" and "hatke" stay typed-only
    const rows = arr
      .filter((e) => e !== "miscellaneous" && e !== "hatke")
      .map((e) => ({ label: e.charAt(0).toUpperCase() + e.slice(1), cmd: `news ${e}` }));
    return sendMessageWTyping(
      from,
      listReply(text, { button: "Pick category", title: "Categories", rows }, useButtons),
      { quoted: msg },
    );
  }

  let newsType = args[0] || "";

  if (!arr.includes(newsType) && newsType != "") {
    return msgInfoObj.fail(`Invalid category _${newsType}_. Send ${prefix}categories to see them.`);
  }

  var options = {
    lang: "en",
    category: newsType,
    numOfResults: 10,
  };

  inshorts.get(options, function (result) {
    if (!Array.isArray(result) || result.length === 0) {
      return msgInfoObj.fail("Couldn't get the news. Try again.");
    }
    const category =
      newsType === "" ? "Top Stories" : newsType.charAt(0).toUpperCase() + newsType.slice(1);
    let message = `📰 *${category} News*\n${readMore}\n`;
    result.forEach((news, i) => {
      message += `${i + 1}. *${news.title}*\n   _— ${news.author}_\n\n`;
    });
    sendMessageWTyping(from, { text: message }, { quoted: msg });
  });
};

export default () => ({
  cmd: ["news", "categories", "cate"],
  desc: "Get the latest news, optionally by category.",
  usage: "news | news <category> | categories",
  example: "news technology | news sports | categories",
  handler,
});
