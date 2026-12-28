// Tap buttons or plain text, per group (`toggle buttons on|off`, msgInfoObj.useButtons).
// Button/row id "cmd:<command and args>" runs that command when tapped (core/messages.js).
// Off: plain text only. Commands that already list their commands in the text need no extra lines.
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

// WhatsApp shows at most 3 reply buttons and cuts labels near 20 characters. `header` is { image } etc.
export const buttonReply = (text, actions, on, header) =>
  on
    ? {
        replyButtons: {
          body: text,
          ...(header && { header }),
          buttons: actions.slice(0, 3).map(({ label, cmd }) => ({
            id: `cmd:${cmd}`,
            text: cut(label, 20),
          })),
        },
      }
    : { text };

// A single-pick list: at most 10 rows in total, titles 24 characters, descriptions 72.
// Sent as a native-flow single_select: Baileys 7.2.4 no longer sends a hosted listMessage, phones drop it.
export const listReply = (text, { button, title, rows }, on) =>
  on
    ? {
        interactive: {
          body: text,
          nativeFlow: {
            buttons: [
              {
                type: "single_select",
                title: cut(button, 20),
                sections: [
                  {
                    title: cut(title, 24),
                    rows: rows.slice(0, 10).map(({ label, desc, cmd }) => ({
                      id: `cmd:${cmd}`,
                      title: cut(label, 24),
                      ...(desc && { description: cut(desc, 72) }),
                    })),
                  },
                ],
              },
            ],
          },
        },
      }
    : { text };

// yt-search videos -> pick list; each row runs `<cmd> <video url>`.
export const videoList = (query, videos, cmd) =>
  listReply(
    `🔎 *${query}*\nPick one:`,
    {
      button: "Pick one",
      title: "Results",
      rows: videos.map((v) => ({
        label: v.title,
        desc: `${v.timestamp} · ${v.author?.name} · ${v.title}`,
        cmd: `${cmd} ${v.url}`,
      })),
    },
    true,
  );

if (import.meta.main) {
  const assert = (await import("node:assert/strict")).default;
  const acts = [1, 2, 3, 4].map((n) => ({ label: `Label number ${n} is long`, cmd: `c${n}` }));
  assert.deepEqual(buttonReply("hi", acts, false), { text: "hi" });
  const { buttons, body } = buttonReply("hi", acts, true).replyButtons;
  assert.equal(body, "hi");
  assert.equal(buttons.length, 3);
  assert.deepEqual(buttons[0], { id: "cmd:c1", text: "Label number 1 is l…" });
  assert.deepEqual(buttonReply("hi", acts, true, { image: "x" }).replyButtons.header, { image: "x" });

  const rows = Array.from({ length: 12 }, (_, i) => ({ label: "x".repeat(40), desc: "d".repeat(99), cmd: `c${i}` }));
  const opts = { button: "Pick", title: "T", rows };
  assert.deepEqual(listReply("hi", opts, false), { text: "hi" });
  const s = listReply("hi", opts, true).interactive.nativeFlow.buttons[0].sections[0];
  assert.equal(s.rows.length, 10);
  assert.equal(s.rows[0].title.length, 24);
  assert.equal(s.rows[0].description.length, 72);
  assert.equal(s.rows[3].id, "cmd:c3");
  assert.equal(listReply("hi", { ...opts, rows: [{ label: "a", cmd: "b" }] }, true).interactive.nativeFlow.buttons[0].sections[0].rows[0].description, undefined);
  const v = videoList("q", [{ title: "T", timestamp: "1:00", author: { name: "A" }, url: "https://youtu.be/x" }], "yt");
  assert.equal(v.interactive.nativeFlow.buttons[0].sections[0].rows[0].id, "cmd:yt https://youtu.be/x");
  console.log("buttons ok");
}
