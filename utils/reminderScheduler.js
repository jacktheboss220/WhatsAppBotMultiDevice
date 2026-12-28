import { getDueReminders, claimReminder, requeueReminder, decideReminder } from "../db/reminders.js";
import { getMemberData } from "../db/members.js";
import { getSock, getCache } from "../core/socketRef.js";
import getCommand from "../core/messages.js";
import { checkBirthdays } from "./birthday.js";

const MAX_ATTEMPTS = 3;

const formatIST = (date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

const DECISION_TEXT = {
  approved: (r) => `✅ The owner approved your scheduled command *${r.command}*. It runs at ${formatIST(r.remindAt)} IST.`,
  rejected: (r) => `❌ The owner rejected your scheduled command *${r.command}*. It will not run.`,
  expired: (r) => `⌛ Your scheduled command *${r.command}* was not approved by the owner before it was due, so it was skipped.`,
};

// Tell the sender, in the chat where they set it, what the owner decided.
export const notifyReminderDecision = (sock, r, approval) =>
  sock.sendMessage(r.from, {
    text: DECISION_TEXT[approval](r),
    mentions: r.from !== r.jid ? [r.jid] : undefined,
  });

let running = false; // a slow run must not overlap the next 60 s tick

export const checkReminders = async () => {
  if (running) return;
  const sock = getSock();
  if (!sock?.user) return; // bot not ready, retry next tick

  running = true;
  try {
    let due;
    try {
      due = await getDueReminders();
    } catch (err) {
      console.error("[REMINDER] DB fetch error:", err.message);
      return;
    }

    for (const reminder of due) {
      try {
        // a command nobody approved by its due time is dropped, and the sender is told once
        if (reminder.command && reminder.approval !== "approved") {
          if (await decideReminder(reminder._id, "expired")) {
            await notifyReminderDecision(sock, reminder, "expired").catch(() => {});
          }
          continue;
        }

        // claim first: if this returns false another run already took it
        if (!(await claimReminder(reminder))) continue;

        // a blocked member's reminders are dropped, not delivered
        const sender = await getMemberData(reminder.jid);
        if (sender?.isBlock) continue;

        // command reminder: run it through the normal pipeline as if the owner typed it, so role,
        // block and disabled-command checks still apply and replies go where it was set
        if (reminder.command) {
          const isGroup = reminder.from !== reminder.jid;
          await getCommand(
            sock,
            {
              key: {
                remoteJid: reminder.from,
                participant: isGroup ? reminder.jid : undefined,
                fromMe: false,
                id: `REMIND${Date.now().toString(16).toUpperCase()}`,
              },
              message: { conversation: reminder.command },
              pushName: sender?.username,
              messageTimestamp: Math.floor(Date.now() / 1000),
              synthetic: true,
            },
            getCache(),
          );
          continue;
        }

        // dashboard reminders have jid === from, even for a group
        const isGroup = reminder.from.endsWith("@g.us");
        // raw = scheduled from the dashboard: send the text as written, after the tag if there is one
        const forWhom = reminder.to
          ? `\n\nFor @${reminder.to.split("@")[0]}, from @${reminder.jid.split("@")[0]}`
          : "";
        const text = reminder.raw
          ? `${reminder.to ? `@${reminder.to.split("@")[0]}\n\n` : ""}${reminder.text}`
          : `⏰ *Reminder!*${forWhom}\n\n📝 ${reminder.text}\n\n_Set for ${formatIST(reminder.remindAt)} IST_`;

        try {
          if (isGroup) {
            await sock.sendMessage(reminder.from, { text, mentions: [reminder.jid, reminder.to].filter((j) => j && !j.endsWith("@g.us")) });
          } else {
            await sock.sendMessage(reminder.from, { text });
          }
        } catch (err) {
          console.error(`[REMINDER] Send failed for ${reminder._id}:`, err.message);
          // repeats simply skip this occurrence; one-offs retry a few times
          if (!reminder.repeat && (reminder.attempts || 0) < MAX_ATTEMPTS)
            await requeueReminder(reminder);
        }
      } catch (err) {
        console.error(`[REMINDER] Error handling ${reminder._id}:`, err.message);
      }
    }
  } finally {
    running = false;
  }
};

let _interval = null;

export const startReminderScheduler = () => {
  if (_interval) return;
  const tick = () => {
    checkReminders();
    const sock = getSock();
    if (sock?.user) checkBirthdays(sock).catch((e) => console.error("[BIRTHDAY]", e.message));
  };
  _interval = setInterval(tick, 60_000); // poll every minute
  checkReminders(); // immediate check catches any missed during downtime
  console.log("[REMINDER] Scheduler started");
};
