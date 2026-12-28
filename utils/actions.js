// Buttons that run code instead of a typed command (confirm/cancel, undo...).
// A tap only carries "act <token>"; the token maps to a closure held in memory for 2 minutes.
// Only the user who got the buttons may use them, and the closure was created after the
// original command passed its own role checks. Lost on restart, which just expires the buttons.
import { randomBytes } from "node:crypto";
import { buttonReply } from "./buttons.js";

const TTL = 120_000;
const pending = new Map(); // token -> { senderJid, run, tokens, expires }

// Off: { text }, nothing stored. On: reply buttons, one per action ({ label, run }).
export const actionButtons = (text, senderJid, actions, on) => {
  if (!on) return { text };
  const now = Date.now();
  for (const [t, p] of pending) if (p.expires < now) pending.delete(t);
  const tokens = actions.map(() => randomBytes(5).toString("hex"));
  actions.forEach((a, i) =>
    pending.set(tokens[i], { senderJid, run: a.run, tokens, expires: now + TTL }),
  );
  return buttonReply(text, actions.map((a, i) => ({ label: a.label, cmd: `act ${tokens[i]}` })), true);
};

// Takes the action out of the store: one tap uses up all buttons of that message.
export const takeAction = (token, senderJid) => {
  const p = pending.get(token);
  if (!p || p.expires < Date.now()) return { error: "expired" };
  if (p.senderJid !== senderJid) return { error: "notyours" };
  p.tokens.forEach((t) => pending.delete(t));
  return { run: p.run };
};

// Destructive step: with buttons on, ask first; off, run straight away as before.
export const confirmFirst = ({ useButtons, sendMessageWTyping, from, msg, senderJid, text, run, extra }) => {
  if (!useButtons) return run();
  const cancel = () => sendMessageWTyping(from, { text: "❌ Cancelled." }, { quoted: msg });
  const actions = [
    { label: "✅ Confirm", run },
    { label: "❌ Cancel", run: cancel },
  ];
  return sendMessageWTyping(from, { ...actionButtons(text, senderJid, actions, true), ...extra }, { quoted: msg });
};

if (import.meta.main) {
  const assert = (await import("node:assert/strict")).default;
  assert.deepEqual(actionButtons("hi", "a", [], false), { text: "hi" });
  let ran = 0;
  const msgs = [];
  const send = async (_f, m) => msgs.push(m);
  await confirmFirst({ useButtons: false, sendMessageWTyping: send, text: "?", run: () => ran++ });
  assert.equal(ran, 1);
  assert.equal(msgs.length, 0);
  await confirmFirst({ useButtons: true, sendMessageWTyping: send, senderJid: "a", text: "?", run: () => ran++ });
  assert.equal(ran, 1);
  const [yes, no] = msgs[0].replyButtons.buttons.map((b) => b.id.split(" ")[1]);
  assert.deepEqual(takeAction(yes, "b"), { error: "notyours" });
  const taken = takeAction(yes, "a");
  await taken.run();
  assert.equal(ran, 2);
  assert.deepEqual(takeAction(yes, "a"), { error: "expired" });
  assert.deepEqual(takeAction(no, "a"), { error: "expired" }); // sibling used up too
  console.log("actions ok");
}
