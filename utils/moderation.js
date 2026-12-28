import { isPrivileged } from "./roles.js";
import { extractPhoneNumber } from "./lid.js";

// WhatsApp group invite and channel links only; ordinary links (YouTube, memes) stay allowed.
const INVITE = /(?:chat\.whatsapp\.com|whatsapp\.com\/channel)\/[\w-]{10,}/i;
const SPAM_COUNT = 6; // this many messages from one member...
const SPAM_WINDOW_MS = 8000; // ...inside this window count as flooding
const NOTICE_COOLDOWN_MS = 30000; // one notice per member per cooldown, deletes still happen

const recent = new Map(); // "group:member" -> message timestamps
const lastNotice = new Map(); // "group:member" -> last notice time

// shortcut: counters live in memory, so a restart forgets them; fine for a 8s window.
setInterval(
  () => {
    const now = Date.now();
    for (const [k, ts] of recent) if (now - ts[ts.length - 1] > SPAM_WINDOW_MS) recent.delete(k);
    for (const [k, t] of lastNotice) if (now - t > NOTICE_COOLDOWN_MS) lastNotice.delete(k);
  },
  5 * 60 * 1000,
).unref();

const isFlooding = (key) => {
  const now = Date.now();
  const ts = (recent.get(key) ?? []).filter((t) => now - t < SPAM_WINDOW_MS);
  ts.push(now);
  recent.set(key, ts);
  return ts.length > SPAM_COUNT;
};

// Deletes the message when antilink / antispam says so. Returns true if it was deleted.
// Admins, the owner and moderators are exempt; the bot needs admin rights to delete.
export async function moderate({
  sock,
  msg,
  from,
  body,
  senderJid,
  senderJidAlt,
  groupData,
  groupAdmins,
  botNumber,
  sendMessageWTyping,
}) {
  const key = `${from}:${senderJid}`;
  const isLink = !!groupData.isAntiLinkOn && INVITE.test(body);
  const isFlood = !!groupData.isAntiSpamOn && isFlooding(key);
  if (!isLink && !isFlood) return false;
  if (groupAdmins.includes(senderJid) || !botNumber.some((b) => groupAdmins.includes(b)))
    return false;
  if (await isPrivileged(sock, senderJid, senderJidAlt)) return false;

  await sendMessageWTyping(from, { delete: msg.key });
  const now = Date.now();
  if (now - (lastNotice.get(key) ?? 0) > NOTICE_COOLDOWN_MS) {
    lastNotice.set(key, now);
    sendMessageWTyping(from, {
      text: `🚫 @${extractPhoneNumber(senderJid)} ${isLink ? "group links are not allowed here." : "slow down, no spamming."}`,
      mentions: [senderJid],
    });
  }
  return true;
}
