const RANK_FIXED = [
  { msgs: 0, name: "Unranked", emoji: "⚪" },
  { msgs: 100, name: "Bronze", emoji: "🥉" },
  { msgs: 1000, name: "Silver", emoji: "🥈" },
  { msgs: 10000, name: "Gold", emoji: "🥇" },
  { msgs: 50000, name: "Platinum", emoji: "💠" },
  { msgs: 100000, name: "Diamond", emoji: "💎" },
];

// Global rank (all groups combined): fixed thresholds, web profile page only
const getRank = (n) => {
  const count = n || 0;
  return [...RANK_FIXED].reverse().find((r) => count >= r.msgs) || RANK_FIXED[0];
};

// Group rank: share of the group's top count, same order as RANK_FIXED
const GROUP_SHARE = [0, 0.01, 0.05, 0.2, 0.5, 1];
const groupTier = (count, top) => {
  if (count < RANK_FIXED[1].msgs) return 0;
  return GROUP_SHARE.findLastIndex((share) => count >= share * top);
};

const getGroupRank = (count, top) => RANK_FIXED[groupTier(count || 0, top)];

// Called after a member's count went up by one. `best` is the highest tier already announced,
// so nobody is congratulated twice after slipping down and climbing back.
const getRankUp = (count, otherTop, best = 0) => {
  const tier = groupTier(count, Math.max(count, otherTop));
  const before = groupTier(count - 1, Math.max(count - 1, otherTop));
  if (tier > before && tier > best) return { ...RANK_FIXED[tier], tier };
  if (count > 100000 && count % 10000 === 0) return { congrats: true };
  return null;
};

export { RANK_FIXED, GROUP_SHARE, getRank, getGroupRank, getRankUp };

if (import.meta.main) {
  const { default: assert } = await import("node:assert");
  assert.equal(getGroupRank(8000, 8000).name, "Diamond");
  assert.equal(getGroupRank(4000, 8000).name, "Platinum");
  assert.equal(getGroupRank(1600, 8000).name, "Gold");
  assert.equal(getGroupRank(99, 99).name, "Unranked");
  assert.equal(getRankUp(4000, 8000).name, "Platinum");
  assert.equal(getRankUp(4000, 8000, 4), null);
  assert.equal(getRankUp(8000, 8000).name, "Diamond");
  assert.equal(getRankUp(8001, 8000, 5), null);
  console.log("ranks ok");
}
