import { createHash, randomBytes } from "crypto";
import mdClient from "./client.js";

// One-time login links for the member page (/me). Only a hash of the token is stored, and the
// TTL index removes expired ones. One live token per member: asking again replaces the old one.
const logins = mdClient.db("MyBotDataDB").collection("MemberLogins");
const TTL_MS = 10 * 60 * 1000;
const hash = (t) => createHash("sha256").update(String(t)).digest("hex");

logins.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});

export const createLoginToken = async (jid) => {
  const token = randomBytes(24).toString("base64url");
  await logins.deleteMany({ jid });
  await logins.insertOne({ _id: hash(token), jid, expiresAt: new Date(Date.now() + TTL_MS) });
  return token;
};

// Atomic find-and-delete: a token works exactly once, even with two simultaneous requests.
export const consumeLoginToken = async (token) => {
  if (typeof token !== "string" || token.length > 100) return null;
  const doc = await logins.findOneAndDelete({ _id: hash(token), expiresAt: { $gt: new Date() } });
  return doc?.jid ?? null;
};
