import groupMetaStore from "./groupMetaStore.js";
import { delGroupMeta } from "./redisCache.js";

// Drop a group's metadata from every layer. Redis goes first: if the in-memory layers were
// cleared first, a message arriving meanwhile would refill them from the stale Redis copy.
export const invalidateGroup = async (cache, jid) => {
  await delGroupMeta(jid); // never rejects
  cache.del(jid + ":groupMetadata");
  groupMetaStore.del(jid);
};
