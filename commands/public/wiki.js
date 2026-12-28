import axios from "axios";

// Wikipedia returns 403 for the default axios User-Agent; policy asks for a descriptive one.
const headers = {
  "User-Agent":
    "WhatsAppBotMultiDevice/1.0 (https://github.com/jacktheboss220/WhatsAppBotMultiDevice)",
};

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;

  if (!args[0])
    return msgInfoObj.fail("No search term given.");

  const query = args.join(" ");

  try {
    const searchRes = await axios.get("https://en.wikipedia.org/w/api.php", {
      params: {
        action: "query",
        list: "search",
        srsearch: query,
        format: "json",
        srlimit: 1,
      },
      headers,
      timeout: 8000,
    });

    const results = searchRes.data.query.search;
    if (!results.length)
      return msgInfoObj.fail(`No Wikipedia results for *${query}*.`);

    const pageId = results[0].pageid;
    const title = results[0].title;

    const summaryRes = await axios.get("https://en.wikipedia.org/w/api.php", {
      params: {
        action: "query",
        pageids: pageId,
        prop: "extracts",
        exintro: true,
        explaintext: true,
        format: "json",
      },
      headers,
      timeout: 8000,
    });

    let extract = summaryRes.data.query.pages[pageId].extract || "";
    // Trim to ~800 chars at sentence boundary
    if (extract.length > 800) {
      extract = extract.slice(0, 800);
      const lastDot = extract.lastIndexOf(".");
      if (lastDot > 400) extract = extract.slice(0, lastDot + 1);
      extract += "\n\n_...read more on Wikipedia_";
    }

    const url = `https://en.wikipedia.org/?curid=${pageId}`;
    sendMessageWTyping(from, { text: `📖 *${title}*\n\n${extract}\n\n🔗 ${url}` }, { quoted: msg });
  } catch (err) {
    console.error("wiki error:", err);
    msgInfoObj.fail("Couldn't reach Wikipedia. Try again.");
  }
};

export default () => ({
  cmd: ["wiki", "wikipedia"],
  desc: "Get a short Wikipedia summary of a topic.",
  usage: "wiki <query>",
  example: "wiki Albert Einstein",
  quoted: "text",
  handler,
});
