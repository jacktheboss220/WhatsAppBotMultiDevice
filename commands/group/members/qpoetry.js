import axios from "axios";
import { buttonReply } from "../../../utils/buttons.js";
const more = String.fromCharCode(8206);
const readMore = more.repeat(4001);

const poetURL = "https://poetrydb.org/";

const get = (path) => axios(poetURL + path, { timeout: 8000 }).then((r) => r.data);
// PoetryDB answers 200 with { status: 404, reason } when nothing matches.
const found = (data) => Array.isArray(data) && data.length > 0;

// Long poems fold behind "Read more" so they don't flood the chat; short ones show whole.
const FOLD_AFTER = 14;
const formatPoem = (p) => {
  const body = p.lines
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return (
    `📜 *${p.title.trim()}*\n✍️ _${p.author}_\n\n` +
    (p.lines.length > FOLD_AFTER ? `${readMore}\n` : "") +
    body
  );
};

const listText = (head, items) =>
  `${head}\n\n${readMore}\n${items.map((t, i) => `${i + 1}. ${t.trim()}`).join("\n")}`;

// `author X`, `author X title Y` (old syntax) and `X | Y` all work; `author` is optional.
const parseQuery = (evv) => {
  let q = evv.replace(/^author\s+/i, "").trim();
  const m = q.match(/\s+title\s+/i) ?? q.match(/\s*\|\s*/);
  return m
    ? { author: q.slice(0, m.index).trim(), title: q.slice(m.index + m[0].length).trim() }
    : { author: q };
};

const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping, evv, useButtons } = msgInfoObj;
  const reply = (text) => sendMessageWTyping(from, { text }, { quoted: msg });
  const sendPoem = (poem, again) =>
    sendMessageWTyping(
      from,
      buttonReply(formatPoem(poem), [{ label: "🔄 Another", cmd: again }], useButtons),
      {
        quoted: msg,
      },
    );
  try {
    if (args.length === 0) {
      const [poem] = await get("random");
      return sendPoem(poem, "qpoetry");
    }

    if (args.length === 1 && args[0].toLowerCase() === "authors") {
      const { authors } = await get("author");
      return reply(listText(`✍️ *Poets* (${authors.length})\n_Try:_ qpoetry <name>`, authors));
    }

    // `titles <author>`: the poet's poem titles
    if (args[0].toLowerCase() === "titles" && args.length > 1) {
      const author = args.slice(1).join(" ");
      const data = await get(`author/${encodeURIComponent(author)}/title`);
      if (!found(data))
        return reply(`No poet found for "${author}". Send *qpoetry authors* for the list.`);
      return reply(
        listText(
          `📚 *${data[0].author ?? author}* — ${data.length} poems\n_Try:_ qpoetry ${author} | <title>`,
          data.map((p) => p.title),
        ),
      );
    }

    const { author, title } = parseQuery(evv);
    const path = title
      ? `author,title/${encodeURIComponent(author)};${encodeURIComponent(title)}`
      : `author/${encodeURIComponent(author)}`;
    const data = await get(path);
    if (!found(data))
      return reply(
        title
          ? `No poem "${title}" by "${author}". Try *qpoetry titles ${author}*.`
          : `No poet found for "${author}". Only English poets in PoetryDB; send *qpoetry authors* for the list.`,
      );
    // No title given: a random poem by that author.
    return sendPoem(
      data[Math.floor(Math.random() * data.length)],
      title ? "qpoetry" : `qpoetry ${author}`,
    );
  } catch (err) {
    console.log("[qpoetry]", err.message);
    return reply("Couldn't reach the poetry service. Try again in a moment.");
  }
};

export default () => ({
  cmd: ["qpt", "qpoetry"],
  desc: "Get a random poem, or one by an author. `authors` lists poets, `titles <author>` lists their poems.",
  usage:
    "qpoetry | qpoetry <author> | qpoetry <author> | <title> | qpoetry titles <author> | qpoetry authors",
  example: "qpoetry Emily Dickinson",
  handler,
});
