import { Router } from "express";
import { member } from "../db/members.js";
import { group } from "../db/groupData.js";
import { consumeLoginToken } from "../db/memberLogin.js";
import { loginBlocked, recordLoginFail } from "../utils/adminAuth.js";
import { RANK_FIXED, getRank } from "../utils/ranks.js";

// Member page API. A member only ever reaches their OWN document: the JID comes from the session
// (set by a one-time link sent to their WhatsApp), never from the request.
const router = Router();

// The only fields a member may change (admin-only fields like isBlock/warnings are not here).
const EDITABLE = { nickname: 30, customStealText: 40, bio: 120, birthday: 10 };
const clean = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim() : null);

const isDate = (v) =>
  /^(19|20)\d\d-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

const requireMember = (req, res, next) =>
  req.session?.memberJid ? next() : res.status(401).json({ error: "Not logged in." });

router.post("/api/me/login", async (req, res) => {
  const key = `me:${req.ip}`;
  if (loginBlocked(key)) return res.status(429).json({ error: "Too many tries. Wait a bit." });
  try {
    const jid = await consumeLoginToken(req.body?.token);
    if (!jid) {
      recordLoginFail(key);
      return res.status(401).json({ error: "This link expired or was already used. Send -me again." });
    }
    const keepAdmin = req.session.isAdmin;
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Session error." });
      if (keepAdmin) req.session.isAdmin = true;
      req.session.memberJid = jid;
      res.json({ ok: true });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/me/logout", (req, res) => {
  delete req.session.memberJid;
  res.json({ ok: true });
});

router.get("/api/me", requireMember, async (req, res) => {
  const jid = req.session.memberJid;
  try {
    const [m, groups] = await Promise.all([
      member.findOne({ _id: jid }),
      group
        .find({ "members.id": jid }, { projection: { grpName: 1, members: { $elemMatch: { id: jid } } } })
        .toArray(),
    ]);
    if (!m) return res.status(404).json({ error: "No data yet. Send the bot a message first." });
    const total = m.totalmsg || 0;
    const rank = getRank(total);
    const next = RANK_FIXED.find((r) => r.msgs > total) || null;
    const names = Object.fromEntries(groups.map((g) => [g._id, g.grpName || "Unnamed group"]));
    res.json({
      name: m.username || "",
      phone: m.phoneNumber || "",
      nickname: m.nickname || "",
      bio: m.bio || "",
      birthday: m.birthday || "",
      customStealText: m.customStealText || "",
      isBlock: !!m.isBlock,
      counts: {
        total,
        text: m.texttotal || 0,
        image: m.imagetotal || 0,
        video: m.videototal || 0,
        sticker: m.stickertotal || 0,
        pdf: m.pdftotal || 0,
      },
      rank: { name: rank.name, emoji: rank.emoji },
      ladder: RANK_FIXED,
      next: next && { name: next.name, emoji: next.emoji, remaining: next.msgs - total, at: next.msgs },
      groups: groups
        .map((g) => ({ name: names[g._id], count: g.members?.[0]?.count || 0 }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      warnings: (m.warning || [])
        .filter((w) => w.count > 0)
        .map((w) => ({ group: names[w.group || w.groupJid] || "Another group", count: w.count })),
      limits: EDITABLE,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/api/me", requireMember, async (req, res) => {
  const jid = req.session.memberJid;
  const set = {};
  const unset = {};
  for (const [field, max] of Object.entries(EDITABLE)) {
    if (!(field in (req.body || {}))) continue;
    const v = clean(req.body[field]);
    if (v === null || v.length > max)
      return res.status(400).json({ error: `${field} must be text up to ${max} characters` });
    // stored as YYYY-MM-DD; round-tripping through Date rejects days like 02-30
    if (field === "birthday" && v && !(isDate(v) && v <= new Date().toISOString().slice(0, 10)))
      return res.status(400).json({ error: "birthday must be a real past date" });
    if (v) set[field] = v;
    else unset[field] = "";
  }
  if (!Object.keys(set).length && !Object.keys(unset).length)
    return res.status(400).json({ error: "Nothing to change." });
  try {
    const m = await member.findOne({ _id: jid }, { projection: { isBlock: 1 } });
    if (!m) return res.status(404).json({ error: "No data yet." });
    if (m.isBlock) return res.status(403).json({ error: "Your profile can't be edited." });
    await member.updateOne(
      { _id: jid },
      { ...(Object.keys(set).length && { $set: set }), ...(Object.keys(unset).length && { $unset: unset }) },
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
