const call = async (method, path, body) => {
  const r = await fetch(path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error || r.statusText);
  }
  return r.json();
};

export const api = {
  get: (path) => call('GET', path),
  post: (path, body) => call('POST', path, body),
  patch: (path, body) => call('PATCH', path, body),
  delete: (path) => call('DELETE', path),
};

// Auth
export const getMe = () => api.get('/api/admin/me');
export const login = (password) => api.post('/api/admin/login', { password });
export const logout = () => api.post('/api/admin/logout');

// Stats
export const getStats = () => api.get('/api/admin/stats');

// Commands
export const getCommands = () => api.get('/api/admin/commands');
export const toggleCommand = (cmd, disabled, aliases) =>
  api.patch(`/api/admin/commands/${encodeURIComponent(cmd)}`, { disabled, aliases });

// Groups
export const getGroups = () => api.get('/api/admin/groups');
export const updateGroup = (jid, update) =>
  api.patch(`/api/admin/groups/${encodeURIComponent(jid)}`, update);
export const getGroupChatHistory = (jid, hours = 24) =>
  api.get(`/api/admin/groups/${encodeURIComponent(jid)}/chat-history?hours=${hours}`);

export const getGroupMembers = (jid) =>
  api.get(`/api/admin/groups/${encodeURIComponent(jid)}/members`);

// Members
export const getMembers = (params) => api.get(`/api/admin/members?${new URLSearchParams(params)}`);
export const memberAction = (jid, action) =>
  api.patch(`/api/admin/members/${encodeURIComponent(jid)}`, { action });

// Analytics
export const getAnalytics = () => api.get('/api/admin/analytics');

// Per-day messages / commands / hourly counts; days = 7 | 14 | 30 | 90
export const getTimeseries = (days = 30) => api.get(`/api/admin/timeseries?days=${days}`);

// Health
export const getHealth = () => api.get('/api/admin/bot/health');

// Broadcast
export const broadcast = (message, targetJids) =>
  api.post('/api/admin/broadcast', { message, targetJids });

// Pairing code login
export const requestPair = (phoneNumber) => api.post('/api/admin/request-pair', { phoneNumber });

// Clear WhatsApp auth (forces re-login)
export const clearAuth = () => api.post('/api/admin/clear-auth');

// Logout bot from WhatsApp (sends proper logout signal)
export const logoutBot = () => api.post('/api/admin/logout-bot');

// Reconnect — spins up a fresh socket (use after logout or clear-auth)
export const reconnectBot = () => api.post('/api/admin/reconnect');

// Full process restart (last resort — use when reconnect alone isn't enough)
export const restartBot = () => api.post('/api/admin/restart');

// Logs
export const getLogs = (params) => api.get(`/api/admin/logs?${new URLSearchParams(params)}`);

// Activity
export const getActivity = () => api.get('/api/admin/activity');

// Command usage stats
// group: a group JID or 'DM'; omit for everything
export const getCommandStats = (group) =>
  api.get(`/api/admin/command-stats${group ? `?group=${encodeURIComponent(group)}` : ''}`);

// Send to a user or group JID: text and/or one media file {data (base64), mimetype, filename}
export const sendDirect = (jid, message, media) =>
  api.post('/api/admin/dm', { jid, message, ...(media && { media }) });

// Recent stickers the bot created; image/download URLs are same-origin so the session cookie applies
export const getStickers = () => api.get('/api/admin/stickers');
export const stickerUrl = (id, download) =>
  `/api/admin/stickers/${id}${download ? '?download=1' : ''}`;

// Scheduled messages
export const getReminders = () => api.get('/api/admin/reminders');
export const addReminder = (body) => api.post('/api/admin/reminders', body);
export const decideReminder = (id, action) => api.post(`/api/admin/reminders/${id}/${action}`, {});
export const deleteReminder = (id) => api.delete(`/api/admin/reminders/${id}`);

// Storage
export const getStorage = () => api.get('/api/admin/storage');
export const getCacheKeys = () => api.get('/api/admin/storage/cache');
export const getCacheValue = (key) =>
  api.get(`/api/admin/storage/cache/value?key=${encodeURIComponent(key)}`);
export const clearTemp = () => api.post('/api/admin/storage/clear-temp');
export const clearWaChats = () => api.post('/api/admin/wa-clear-chats', { confirm: true });
export const clearCache = () => api.post('/api/admin/storage/clear-cache');

// YT Cookies
export const getYtCookies = () => api.get('/api/admin/yt-cookies');
export const saveYtCookies = (content) => api.post('/api/admin/yt-cookies', { content });

// Helpers
export function fmtUptime(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function fmtBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}
