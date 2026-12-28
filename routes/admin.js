import { Router } from "express";
import { group } from "../db/groupData.js";
import { member } from "../db/members.js";
import { bot, getBotData } from "../db/botData.js";
import { cmdToText } from "../utils/commandLoader.js";
import mdClient from "../db/client.js";
import passport from "passport";
import { normalizeJID } from "../utils/lid.js";
import messageQueue from "../queue/messageQueue.js";
import { pushActivity, getLogs, getActivity } from "../notify/adminEvents.js";
import { searchLogs } from "../db/logs.js";
import { getCommandStats } from "../db/cmdStats.js";
import { getDailyStats } from "../db/dailyStats.js";
import { listStickers, getSticker } from "../db/stickers.js";
import {
  insertReminder,
  listPendingReminders,
  deleteReminderById,
  decideReminder,
} from "../db/reminders.js";
import { notifyReminderDecision } from "../utils/reminderScheduler.js";
import groupMetaStore from "../cache/groupMetaStore.js";
import userDevicesCache from "../cache/userDevicesCache.js";
import { clearGroupMeta, isRedisEnabled } from "../cache/redisCache.js";
import getRedisClient from "../cache/redisClient.js";
import { MongoClient, ObjectId } from "mongodb";
import { readdir, stat, unlink } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { getCookiesContent, saveCookies } from "../functions/cookieManager.js";
import {
  checkAdminPassword,
  loginBlocked,
  recordLoginFail,
  clearLoginFails,
  isAllowedGoogleProfile,
} from "../utils/adminAuth.js";
import { escapeHtml } from "../notify/telegram.js";

const router = Router();

// New session id on login (prevents session fixation), then flag it as admin.
const grantAdmin = (req, cb) =>
  req.session.regenerate((err) => {
    if (err) return cb(err);
    req.session.isAdmin = true;
    cb();
  });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isStr = (v, max) => typeof v === "string" && v.length <= max;

// ── Auth middleware ────────────────────────────────────────────────────────────
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Unauthorized" });
  return res.redirect("/admin/login");
}

// ── Public bot status (no auth — used by index.ejs to poll connection state) ──
router.get("/api/status", (req, res) => {
  const sock = req.app.locals.sock;
  res.json({
    connected: !!sock?.user,
    registered: !!sock?.authState?.creds?.registered,
  });
});

// ── Public pairing code endpoint (same trust level as the QR page) ───────────
// Anyone who can see the QR page can also request a pairing code.
router.post("/api/pair", async (req, res) => {
  const { phoneNumber } = req.body;
  if (!phoneNumber) return res.status(400).json({ error: "Phone number required." });

  const sock = req.app.locals.sock;
  if (!sock) return res.status(503).json({ error: "Bot is not ready yet. Try again in a moment." });

  if (sock.authState?.creds?.registered) {
    return res
      .status(400)
      .json({ error: "Bot is already logged in. Use the admin panel to manage the connection." });
  }

  try {
    const clean = String(phoneNumber).replace(/\D/g, "");
    if (clean.length < 7)
      return res
        .status(400)
        .json({ error: "Invalid phone number — include country code, digits only." });
    const code = await sock.requestPairingCode(clean);
    res.json({ ok: true, code });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── JSON auth endpoints (used by React app) ────────────────────────────────────

router.get("/api/admin/me", (req, res) => {
  const googleAuthEnabled = !!req.app.locals.googleAuthEnabled;
  if (req.session?.isAdmin) return res.json({ authenticated: true, googleAuthEnabled });
  res.status(401).json({ authenticated: false, googleAuthEnabled });
});

router.post("/api/admin/login", (req, res) => {
  if (loginBlocked(req.ip))
    return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
  if (checkAdminPassword(req.body?.password)) {
    clearLoginFails(req.ip);
    return grantAdmin(req, (err) =>
      err ? res.status(500).json({ error: "Session error." }) : res.json({ ok: true }),
    );
  }
  recordLoginFail(req.ip);
  res.status(401).json({ error: "Incorrect password." });
});

router.post("/api/admin/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ── Legacy form login/logout (kept for QR page fallback) ─────────────────────

router.get("/admin/login", (req, res) => {
  // Serve React SPA — index.html is served by the static middleware in index.js
  // This GET is only reached when the static file isn't found; redirect to root.
  if (req.session?.isAdmin) return res.redirect("/admin");
  res.redirect("/admin/#/login");
});

router.post("/admin/login", (req, res) => {
  if (loginBlocked(req.ip))
    return res.status(429).send("Too many attempts. Try again in 15 minutes.");
  if (checkAdminPassword(req.body?.password)) {
    clearLoginFails(req.ip);
    return grantAdmin(req, (err) =>
      err ? res.status(500).send("Session error.") : res.redirect("/admin"),
    );
  }
  recordLoginFail(req.ip);
  // (was res.render("login") — that view doesn't exist, so a wrong password was a 500)
  res.redirect("/admin/#/login");
});

router.post("/admin/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/admin/login"));
});

// ── Google OAuth (only when credentials are configured) ────────────────────────
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  router.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

  router.get(
    "/auth/google/callback",
    passport.authenticate("google", {
      failureRedirect: "/admin/#/login?error=google_failed",
      failureMessage: true,
    }),
    (req, res) => {
      const email = req.user?.emails?.[0]?.value || "";
      if (!isAllowedGoogleProfile(req.user, process.env.GOOGLE_ALLOWED_EMAILS)) {
        req.logout(() => {});
        return res.status(401).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>401 – Not Authorised</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#080c14;color:#f1f5f9;font-family:system-ui,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center}
    .card{background:#0d1420;border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:48px 40px;text-align:center;max-width:420px;width:90%}
    .code{font-size:72px;font-weight:700;color:#ef4444;line-height:1}
    h1{font-size:22px;margin:16px 0 8px}
    p{color:#94a3b8;font-size:14px;line-height:1.6}
    .email{background:#121c2c;border:1px solid rgba(239,68,68,.3);color:#ef4444;border-radius:8px;padding:8px 14px;display:inline-block;margin:14px 0;font-size:13px;word-break:break-all}
    a{display:inline-block;margin-top:24px;padding:10px 24px;background:#3b82f6;color:#fff;border-radius:8px;text-decoration:none;font-size:14px}
    a:hover{background:#2563eb}
  </style>
</head>
<body>
  <div class="card">
    <div class="code">401</div>
    <h1>Not Authorised</h1>
    <p>This Google account is not allowed to access the admin panel.</p>
    <div class="email">${escapeHtml(email)}</div>
    <p>Contact the bot owner to get access.</p>
    <a href="/auth/google">Try a different account</a>
  </div>
</body>
</html>`);
      }
      grantAdmin(req, (err) =>
        err ? res.status(500).send("Session error.") : res.redirect("/admin/"),
      );
    },
  );
}

// ── API: Stats ─────────────────────────────────────────────────────────────────
router.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    const [groupCount, memberCount, botData] = await Promise.all([
      group.countDocuments(),
      member.countDocuments(),
      getBotData(),
    ]);
    res.json({
      uptime: Math.floor(process.uptime()),
      groupCount,
      memberCount,
      botNumber: process.env.BOT_NUMBER?.split(",")[0] || "Unknown",
      disabledGlobally: botData?.disabledGlobally || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Analytics (new) ───────────────────────────────────────────────────────
router.get("/api/admin/analytics", requireAdmin, async (req, res) => {
  try {
    const [groups, members] = await Promise.all([
      group.find({}, { projection: { grpName: 1, totalMsgCount: 1, isBotOn: 1 } }).toArray(),
      member.find({}).toArray(),
    ]);

    // Top 10 groups by messages
    const topGroups = [...groups]
      .sort((a, b) => (b.totalMsgCount || 0) - (a.totalMsgCount || 0))
      .slice(0, 10)
      .map((g) => ({
        name: (g.grpName || g._id).slice(0, 22),
        messages: g.totalMsgCount || 0,
        active: g.isBotOn,
      }));

    // Top 10 members by total messages
    const topMembers = [...members]
      .sort((a, b) => (b.totalmsg || 0) - (a.totalmsg || 0))
      .slice(0, 10)
      .map((m) => ({
        name: (m.username || m._id.split("@")[0]).slice(0, 22),
        messages: m.totalmsg || 0,
      }));

    // Message type aggregation
    const typeBreakdown = members.reduce(
      (acc, m) => {
        acc.text += m.texttotal || 0;
        acc.image += m.imagetotal || 0;
        acc.video += m.videototal || 0;
        acc.sticker += m.stickertotal || 0;
        acc.pdf += m.pdftotal || 0;
        return acc;
      },
      { text: 0, image: 0, video: 0, sticker: 0, pdf: 0 },
    );

    const totalMessages = Object.values(typeBreakdown).reduce((a, b) => a + b, 0);
    const activeGroups = groups.filter((g) => g.isBotOn).length;
    const blockedMembers = members.filter((m) => m.isBlock).length;

    res.json({
      topGroups,
      topMembers,
      typeBreakdown,
      totalMessages,
      activeGroups,
      blockedMembers,
      totalGroups: groups.length,
      totalMembers: members.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Per-day message / command counts (feeds the trend charts) ────────────
router.get("/api/admin/timeseries", requireAdmin, async (req, res) => {
  const days = [7, 14, 30, 90].includes(+req.query.days) ? +req.query.days : 30;
  try {
    res.json({ days: await getDailyStats(days) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Bot Health (new) ──────────────────────────────────────────────────────
router.get("/api/admin/bot/health", requireAdmin, (req, res) => {
  try {
    const mem = process.memoryUsage();
    res.json({
      uptime: Math.floor(process.uptime()),
      memory: {
        heapUsed: mem.heapUsed,
        heapTotal: mem.heapTotal,
        rss: mem.rss,
        external: mem.external,
      },
      connected: !!req.app.locals.sock?.user,
      nodeVersion: process.version,
      pid: process.pid,
      platform: process.platform,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Broadcast (new) ───────────────────────────────────────────────────────
router.post("/api/admin/broadcast", requireAdmin, async (req, res) => {
  const { message, targetJids } = req.body;
  if (typeof message !== "string" || !message.trim())
    return res.status(400).json({ error: "Message is required." });
  if (message.length > 4096) return res.status(400).json({ error: "Message too long (max 4096)." });
  if (
    targetJids !== undefined &&
    !(
      Array.isArray(targetJids) &&
      targetJids.length <= 2000 &&
      targetJids.every((j) => isStr(j, 100) && j.includes("@"))
    )
  )
    return res.status(400).json({ error: "targetJids must be a list of JIDs." });

  const sock = req.app.locals.sock;
  if (!sock) return res.status(503).json({ error: "Bot is not connected. Cannot send messages." });

  try {
    // Resolve target JIDs
    let jids = targetJids;
    if (!Array.isArray(jids) || jids.length === 0) {
      const activeGroups = await group
        .find({ isBotOn: true }, { projection: { _id: 1 } })
        .toArray();
      jids = activeGroups.map((g) => g._id);
    }

    let sent = 0,
      failed = 0;
    for (const jid of jids) {
      try {
        await messageQueue.enqueue(jid, () => sock.sendMessage(jid, { text: message.trim() }), 2);
        sent++;
      } catch {
        failed++;
      }
    }

    pushActivity("broadcast_sent", {
      sent,
      failed,
      total: jids.length,
      preview: message.trim().slice(0, 60),
    });
    res.json({ ok: true, sent, failed, total: jids.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Reconnect — creates a fresh socket without restarting the process ────
// Use this after logout or clear-auth so the bot gets a new QR/pairing code.
router.post("/api/admin/reconnect", requireAdmin, async (req, res) => {
  try {
    const reconnect = req.app.locals.reconnect;
    if (!reconnect) return res.status(503).json({ error: "Reconnect function not available." });

    // Fire and don't await — startSock is async and the QR/connect events
    // will be broadcast via WebSocket once the new socket is ready.
    reconnect();

    res.json({
      ok: true,
      message: "Reconnecting… watch the QR page for the new QR code or use the pairing code.",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Restart the Node process (full restart) ───────────────────────────────
// Only needed if reconnect alone isn't enough (e.g. memory issues).
// Spawns a new copy of this process then exits the current one.
router.post("/api/admin/restart", requireAdmin, (req, res) => {
  res.json({ ok: true, message: "Process restarting…" });
  setTimeout(async () => {
    const { spawn } = await import("child_process");
    const child = spawn(process.execPath, process.argv.slice(1), {
      cwd: process.cwd(),
      env: process.env,
      stdio: "inherit",
      detached: true,
    });
    child.unref();
    process.exit(0);
  }, 600);
});

// ── API: Logout bot from WhatsApp (new) ───────────────────────────────────────
router.post("/api/admin/logout-bot", requireAdmin, async (req, res) => {
  const sock = req.app.locals.sock;
  if (!sock) return res.status(503).json({ error: "Bot is not connected." });
  try {
    await sock.logout("Admin logout via dashboard");
    req.app.locals.sock = null;
    res.json({ ok: true, message: "Bot logged out of WhatsApp. Restart the bot to reconnect." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Pairing code (admin dashboard - requires auth) ───────────────────────
router.post("/api/admin/request-pair", requireAdmin, async (req, res) => {
  const { phoneNumber } = req.body;
  if (!phoneNumber) return res.status(400).json({ error: "Phone number is required." });

  const sock = req.app.locals.sock;
  if (!sock) return res.status(503).json({ error: "Bot socket is not ready." });

  if (sock.authState?.creds?.registered) {
    return res
      .status(400)
      .json({ error: "Bot is already logged in. Clear auth first, then restart the bot." });
  }

  try {
    // Strip everything except digits
    const clean = phoneNumber.replace(/\D/g, "");
    if (clean.length < 7) return res.status(400).json({ error: "Invalid phone number." });

    const code = await sock.requestPairingCode(clean);
    res.json({ ok: true, code });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Clear auth database (new) ────────────────────────────────────────────
router.post("/api/admin/clear-auth", requireAdmin, async (req, res) => {
  try {
    const authCollection = mdClient.db("MyBotDataDB").collection("AuthState");
    const result = await authCollection.deleteMany({});
    res.json({
      ok: true,
      deleted: result.deletedCount,
      message: "Auth cleared. Restart the bot to get a new QR code or pairing code.",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Commands ──────────────────────────────────────────────────────────────
router.get("/api/admin/commands", requireAdmin, async (req, res) => {
  try {
    const [cmds, botData] = await Promise.all([cmdToText(), getBotData()]);
    const disabled = botData?.disabledGlobally || [];
    const annotate = (list, type) =>
      list.map((c) => ({ ...c, type, disabledGlobally: c.cmd.some((k) => disabled.includes(k)) }));
    res.json({
      publicCommands: annotate(cmds.publicCommands, "public"),
      groupCommands: annotate(cmds.groupCommands, "group"),
      adminCommands: annotate(cmds.adminCommands, "admin"),
      ownerCommands: annotate(cmds.ownerCommands, "owner"),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/api/admin/commands/:cmd", requireAdmin, async (req, res) => {
  const { disabled, aliases = [] } = req.body;
  const primary = decodeURIComponent(req.params.cmd);
  if (
    !isStr(primary, 40) ||
    !Array.isArray(aliases) ||
    aliases.length > 20 ||
    !aliases.every((a) => isStr(a, 40))
  )
    return res.status(400).json({ error: "Invalid command name or aliases." });
  const allKeys = [...new Set([primary, ...aliases])];
  try {
    if (disabled) {
      await bot.updateOne(
        { _id: "bot" },
        {
          $setOnInsert: { youtube_session: "" },
          $addToSet: { disabledGlobally: { $each: allKeys } },
        },
        { upsert: true },
      );
    } else {
      await bot.updateOne({ _id: "bot" }, { $pullAll: { disabledGlobally: allKeys } });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Groups ────────────────────────────────────────────────────────────────
router.get("/api/admin/groups", requireAdmin, async (req, res) => {
  try {
    const groups = await group.find({}, { projection: { chatHistory: 0 } }).toArray();
    res.json(groups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/api/admin/groups/:jid", requireAdmin, async (req, res) => {
  const jid = decodeURIComponent(req.params.jid);
  const allowed = [
    "isBotOn",
    "isChatBotOn",
    "isImgOn",
    "is91Only",
    "isAutoStickerOn",
    "isRankNotifOn",
    "isBirthdayOn",
    "isButtonsOn",
    "isAntiLinkOn",
    "isAntiSpamOn",
    "cmdBlocked",
    "rules",
    "welcome",
  ];
  const update = {};
  for (const key of allowed) {
    if (!(key in req.body)) continue;
    const v = req.body[key];
    if ((key === "rules" || key === "welcome") && !isStr(v, 2000))
      return res.status(400).json({ error: `${key} must be text up to 2000 characters` });
    if (
      key === "cmdBlocked" &&
      !(Array.isArray(v) && v.length <= 200 && v.every((c) => isStr(c, 40)))
    )
      return res.status(400).json({ error: "cmdBlocked must be a list of command names" });
    if (key.startsWith("is") && typeof v !== "boolean")
      return res.status(400).json({ error: `${key} must be true or false` });
    update[key] = v;
  }
  if (!Object.keys(update).length) return res.status(400).json({ error: "No valid fields" });
  try {
    await group.updateOne({ _id: jid }, { $set: update });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/api/admin/groups/:jid/members", requireAdmin, async (req, res) => {
  const jid = decodeURIComponent(req.params.jid);
  try {
    const grp = await group.findOne({ _id: jid }, { projection: { members: 1 } });
    res.json(grp?.members || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/api/admin/groups/:jid/chat-history", requireAdmin, async (req, res) => {
  const jid = decodeURIComponent(req.params.jid);
  const hours = Math.min(Math.max(parseInt(req.query.hours || 24), 1), 24);
  try {
    const chatLogs = mdClient.db("MyBotDataDB").collection("ChatLogs");
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    const messages = await chatLogs
      .find({ groupJid: jid, timestamp: { $gte: since } })
      .sort({ timestamp: 1 })
      .toArray();
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Members ───────────────────────────────────────────────────────────────
router.get("/api/admin/members", requireAdmin, async (req, res) => {
  const { sort = "totalmsg", order = "desc" } = req.query;
  // query params can arrive as arrays/objects (?search[$ne]=x): only accept plain strings, escape regex chars
  const search =
    typeof req.query.search === "string" ? escapeRegex(req.query.search.slice(0, 100)) : "";
  const pageN = Math.max(parseInt(req.query.page) || 1, 1);
  const limitN = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
  const skip = (pageN - 1) * limitN;
  const query = search
    ? {
        $or: [
          { _id: { $regex: search, $options: "i" } },
          { username: { $regex: search, $options: "i" } },
        ],
      }
    : {};
  const allowedSort = [
    "totalmsg",
    "texttotal",
    "imagetotal",
    "videototal",
    "stickertotal",
    "pdftotal",
    "username",
  ];
  const sortField = allowedSort.includes(sort) ? sort : "totalmsg";
  const sortDir = order === "asc" ? 1 : -1;
  try {
    const [members, total] = await Promise.all([
      member
        .find(query)
        .sort({ [sortField]: sortDir })
        .skip(skip)
        .limit(limitN)
        .toArray(),
      member.countDocuments(query),
    ]);
    res.json({ members, total, page: pageN, limit: limitN });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/api/admin/members/:jid", requireAdmin, async (req, res) => {
  const jid = decodeURIComponent(req.params.jid);
  const { action } = req.body;
  try {
    if (action === "block") {
      await member.updateOne({ _id: jid }, { $set: { isBlock: true } });
      pushActivity("member_blocked", { jid });
    } else if (action === "unblock") {
      await member.updateOne({ _id: jid }, { $set: { isBlock: false } });
      pushActivity("member_unblocked", { jid });
    } else if (action === "resetWarnings") {
      await member.updateOne({ _id: jid }, { $set: { warning: [] } });
    } else if (action === "resetMsgCount") {
      await member.updateOne(
        { _id: jid },
        {
          $set: {
            totalmsg: 0,
            texttotal: 0,
            imagetotal: 0,
            videototal: 0,
            stickertotal: 0,
            pdftotal: 0,
          },
        },
      );
    } else {
      return res.status(400).json({ error: "Unknown action" });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Logs ──────────────────────────────────────────────────────────────────
router.get("/api/admin/logs", requireAdmin, async (req, res) => {
  const { limit = 200, level = "all", since = 0, history, q, before } = req.query;
  if (!history) return res.json({ logs: getLogs(limit, level, since) });
  // history = warn/error lines saved in Mongo, so they survive restarts.
  try {
    res.json({ logs: await searchLogs({ level, q, before, limit }) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Activity feed ─────────────────────────────────────────────────────────
router.get("/api/admin/activity", requireAdmin, (_req, res) => {
  res.json({ activity: getActivity() });
});

// ── API: Command usage stats ───────────────────────────────────────────────────
// Persisted in MongoDB (survives restarts), { stats: { command: count } }
router.get("/api/admin/command-stats", requireAdmin, async (_req, res) => {
  try {
    const rows = await getCommandStats(isStr(_req.query.group, 100) ? _req.query.group : undefined);
    res.json({ stats: Object.fromEntries(rows.map((r) => [r._id, r.count])) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: YT Cookies ────────────────────────────────────────────────────────────
router.get("/api/admin/yt-cookies", requireAdmin, async (req, res) => {
  try {
    const content = await getCookiesContent();
    res.json({ content: content || "" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/admin/yt-cookies", requireAdmin, async (req, res) => {
  const { content } = req.body;
  if (!isStr(content, 500_000))
    return res.status(400).json({ error: "content required (text, max 500 KB)" });
  try {
    await saveCookies(content);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Send message (DM or group): text and/or one media file ───────────────
const MAX_MEDIA = 7 * 1024 * 1024; // body limit is 10 MB JSON; base64 adds ~33%

// Baileys content for a media upload; the caption (or text) rides along where WhatsApp allows it.
const mediaContent = ({ data, mimetype, filename }, caption) => {
  const buffer = Buffer.from(data, "base64");
  if (!buffer.length || buffer.length > MAX_MEDIA) return null;
  if (mimetype.startsWith("image/")) return { image: buffer, caption };
  if (mimetype.startsWith("video/")) return { video: buffer, caption, mimetype };
  if (mimetype.startsWith("audio/")) return { audio: buffer, mimetype };
  return { document: buffer, mimetype, fileName: filename || "file", caption };
};

router.post("/api/admin/dm", requireAdmin, async (req, res) => {
  const { jid, message = "", media } = req.body;
  const text = typeof message === "string" ? message.trim() : "";
  if (!isStr(jid, 100) || !jid.trim()) return res.status(400).json({ error: "jid is required." });
  if (typeof message !== "string" || message.length > 4096)
    return res.status(400).json({ error: "Message too long (max 4096)." });
  if (
    media !== undefined &&
    !(isStr(media?.data, MAX_MEDIA * 1.4) && isStr(media?.mimetype, 100) && /^[\w.+-]+\/[\w.+-]+$/.test(media.mimetype) && (media.filename === undefined || isStr(media.filename, 200)))
  )
    return res.status(400).json({ error: "Invalid media." });
  if (!text && !media) return res.status(400).json({ error: "Message or media is required." });

  const content = media ? mediaContent(media, text || undefined) : { text };
  if (!content) return res.status(413).json({ error: "Media empty or too large (max 7 MB)." });

  const sock = req.app.locals.sock;
  if (!sock) return res.status(503).json({ error: "Bot is not connected." });
  try {
    const normalized = await normalizeJID(sock, jid.trim());
    await messageQueue.enqueue(normalized, () => sock.sendMessage(normalized, content), 0);
    pushActivity("dm_sent", {
      to: jid,
      preview: (text || `[${media.mimetype}]`).slice(0, 60),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Scheduled messages (Reminders collection, raw text) ───────────────────
router.get("/api/admin/reminders", requireAdmin, async (_req, res) => {
  try {
    res.json({ reminders: await listPendingReminders() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/admin/reminders", requireAdmin, async (req, res) => {
  const { jid, text, remindAt, repeat, to } = req.body;
  const when = new Date(remindAt);
  if (!isStr(jid, 100) || !jid.includes("@") || !isStr(text, 4096) || !text.trim())
    return res.status(400).json({ error: "jid and text (max 4096) are required." });
  if (Number.isNaN(+when) || when <= new Date())
    return res.status(400).json({ error: "remindAt must be a future time." });
  if (repeat && !["daily", "weekly"].includes(repeat))
    return res.status(400).json({ error: "repeat must be daily or weekly." });
  // `to` tags one member of a group, like `remind @user`
  if (to && (!isStr(to, 100) || !/@(s\.whatsapp\.net|lid)$/.test(to) || !jid.trim().endsWith("@g.us")))
    return res.status(400).json({ error: "to must be a user, and jid a group." });
  try {
    await insertReminder({
      jid: jid.trim(),
      from: jid.trim(),
      to: to || null,
      text: text.trim(),
      remindAt: when,
      reminded: false,
      repeat: repeat || null,
      raw: true,
      createdAt: new Date(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/api/admin/reminders/:id", requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Bad id." });
  try {
    const { deletedCount } = await deleteReminderById(new ObjectId(req.params.id));
    res.json({ ok: !!deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Owner decision on a command reminder a member scheduled; the sender is told in their chat.
for (const [action, approval] of [["approve", "approved"], ["reject", "rejected"]]) {
  router.post(`/api/admin/reminders/:id/${action}`, requireAdmin, async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Bad id." });
    try {
      const r = await decideReminder(new ObjectId(req.params.id), approval);
      if (!r) return res.status(404).json({ error: "Not waiting for approval." });
      const sock = req.app.locals.sock;
      const notified = !!sock?.user && (await notifyReminderDecision(sock, r, approval).then(() => true, () => false));
      res.json({ ok: true, notified });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

// ── API: Storage / caches ──────────────────────────────────────────────────────
const TEMP_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "temp");
const TEMP_MIN_AGE = 10 * 60_000; // never touch files an in-flight ffmpeg job may still use

const tempFiles = async () => {
  const names = await readdir(TEMP_DIR).catch(() => []);
  const files = [];
  for (const name of names) {
    const st = await stat(path.join(TEMP_DIR, name)).catch(() => null);
    if (st?.isFile()) files.push({ name, size: st.size, age: Date.now() - st.mtimeMs });
  }
  return files;
};

// dbStats is outside Stable API v1, so mdClient (strict) can't run it; use a plain client for it.
let statsClient;
const dbStats = () => {
  statsClient ??= new MongoClient(process.env.MONGODB_KEY);
  return statsClient.db("MyBotDataDB").stats();
};

router.get("/api/admin/storage", requireAdmin, async (_req, res) => {
  try {
    const [files, db] = await Promise.all([
      tempFiles(),
      dbStats(),
    ]);
    res.json({
      temp: { files: files.length, bytes: files.reduce((n, f) => n + f.size, 0) },
      db: { dataSize: db.dataSize, storageSize: db.storageSize, collections: db.collections },
      cache: { groupMeta: groupMetaStore.keys().length },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Read-only cache inspector: Redis keys grouped by prefix (gm:, ud:, rl:, ...), or the in-memory
// group metadata when Redis is off. Capped so a huge keyspace can't stall the request.
const SCAN_CAP = 5000;
const PER_PREFIX = 50;

router.get("/api/admin/storage/cache", requireAdmin, async (_req, res) => {
  try {
    if (!isRedisEnabled) {
      const keys = groupMetaStore.keys();
      return res.json({
        source: "memory",
        total: keys.length,
        groups: [{ prefix: "gm", count: keys.length, keys: keys.slice(0, PER_PREFIX).map((key) => ({ key })) }],
      });
    }
    const r = await getRedisClient();
    const byPrefix = {};
    let total = 0;
    scan: for await (const batch of r.scanIterator({ MATCH: "*", COUNT: 500 })) {
      for (const k of [].concat(batch)) {
        (byPrefix[k.split(":")[0]] ||= []).push(k);
        if (++total >= SCAN_CAP) break scan;
      }
    }
    const groups = await Promise.all(
      Object.entries(byPrefix).map(async ([prefix, all]) => ({
        prefix,
        count: all.length,
        keys: await Promise.all(
          all.slice(0, PER_PREFIX).map(async (key) => ({
            key,
            type: await r.type(key),
            ttl: await r.ttl(key), // -1 = no expiry
          })),
        ),
      })),
    );
    res.json({ source: "redis", total, capped: total >= SCAN_CAP, groups });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/api/admin/storage/cache/value", requireAdmin, async (req, res) => {
  const { key } = req.query;
  if (!isStr(key, 300) || !key) return res.status(400).json({ error: "key required." });
  try {
    let value;
    if (!isRedisEnabled) value = groupMetaStore.get(key);
    else {
      const r = await getRedisClient();
      const type = await r.type(key);
      value =
        type === "string" ? await r.get(key)
        : type === "hash" ? await r.hGetAll(key)
        : type === "list" ? await r.lRange(key, 0, 99)
        : type === "set" ? await r.sMembers(key)
        : type === "zset" ? await r.zRange(key, 0, 99)
        : null;
      if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { /* plain string */ }
      }
    }
    if (value === undefined || value === null) return res.status(404).json({ error: "Key not found." });
    const text = JSON.stringify(value, null, 2);
    res.json({ text: text.length > 20000 ? text.slice(0, 20000) + "\n… truncated" : text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/api/admin/storage/clear-temp", requireAdmin, async (_req, res) => {
  const old = (await tempFiles()).filter((f) => f.age > TEMP_MIN_AGE);
  await Promise.all(old.map((f) => unlink(path.join(TEMP_DIR, f.name)).catch(() => {})));
  res.json({ ok: true, removed: old.length });
});

router.post("/api/admin/storage/clear-cache", requireAdmin, async (_req, res) => {
  try {
    groupMetaStore.flushAll();
    await clearGroupMeta();
    await userDevicesCache.flushAll();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: Clear every chat on the bot's WhatsApp account ───────────────────────
// Empties every chat; DM chats are then deleted from the list, groups stay. Runs in the background: one app-state patch per chat.
// shortcut: no chat store exists, so the chat list = groups the bot is in + every known member DM; upgrade if chats outside those matter.
let clearingChats = false;
router.post("/api/admin/wa-clear-chats", requireAdmin, async (req, res) => {
  const sock = req.app.locals.sock;
  if (!sock?.user) return res.status(503).json({ error: "Bot is not connected." });
  if (req.body?.confirm !== true) return res.status(400).json({ error: "Confirmation required." });
  if (clearingChats) return res.status(409).json({ error: "Already clearing chats." });
  try {
    const groups = Object.keys(await sock.groupFetchAllParticipating());
    const dms = (await member.find({}, { projection: { _id: 1 } }).toArray()).map((m) => m._id);
    const jids = [...new Set([...groups, ...dms])];
    clearingChats = true;
    res.json({ ok: true, total: jids.length });
    let done = 0;
    let failed = 0;
    for (const jid of jids) {
      try {
        const lastMessages = { lastMessageTimestamp: Math.floor(Date.now() / 1000) };
        await sock.chatModify({ clear: true, lastMessages }, jid);
        // DMs are then removed from the chat list; groups stay (emptied).
        if (!jid.endsWith("@g.us")) await sock.chatModify({ delete: true, lastMessages }, jid);
        done++;
      } catch (e) {
        failed++;
        console.warn("[clear-chats]", jid, e.message);
      }
      await new Promise((r) => setTimeout(r, 300)); // don't hammer app-state sync
    }
    clearingChats = false;
    console.log(`[clear-chats] done: ${done} cleared, ${failed} failed`);
    pushActivity("chats_cleared", { done, failed });
  } catch (err) {
    clearingChats = false;
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else console.error("[clear-chats]", err.message);
  }
});

// ── API: Recent stickers (latest the bot created) ─────────────────────────────
router.get("/api/admin/stickers", requireAdmin, async (_req, res) => {
  try {
    res.json({ stickers: await listStickers() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/api/admin/stickers/:id", requireAdmin, async (req, res) => {
  try {
    const s = await getSticker(req.params.id);
    if (!s) return res.status(404).json({ error: "Sticker not found (only the latest few are kept)." });
    res.type("image/webp");
    if (req.query.download) res.attachment(`sticker-${s._id}.webp`);
    res.send(s.buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
