import { member } from "../db/members.js";
import { group } from "../db/groupData.js";

// today in IST as "YYYY-MM-DD"
const istToday = (now) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

// "MM-DD" values celebrated today; 29 Feb birthdays move to 28 Feb in other years
const daysFor = (today) => {
  const year = Number(today.slice(0, 4));
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  const day = today.slice(5);
  return day === "02-28" && !leap ? [day, "02-29"] : [day];
};

// Called every scheduler tick: wishes once a day in each group that has `toggle birthday on`.
const checkBirthdays = async (sock, now = new Date()) => {
  const today = istToday(now);

  const people = await member
    .find(
      { birthday: { $regex: `-(${daysFor(today).join("|")})$` }, isBlock: { $ne: true } },
      { projection: { _id: 1 } },
    )
    .toArray();
  if (!people.length) return;
  const ids = people.map((p) => p._id);

  const groups = await group
    .find(
      {
        isBirthdayOn: true,
        isBotOn: true,
        birthdayWishedOn: { $ne: today },
        "members.id": { $in: ids },
      },
      { projection: { _id: 1 } },
    )
    .toArray();

  for (const { _id } of groups) {
    try {
      // members[] keeps people who left, so check who is in the group now
      const { participants } = await sock.groupMetadata(_id);
      const here = ids.filter((id) => participants.some((p) => p.id === id));
      // claim before sending, so a failure can never wish twice
      const claim = await group.updateOne(
        { _id, birthdayWishedOn: { $ne: today } },
        { $set: { birthdayWishedOn: today } },
      );
      if (!claim.modifiedCount || !here.length) continue;
      const tags = here.map((id) => `@${id.split("@")[0]}`).join(" ");
      await sock.sendMessage(_id, {
        text: `🎂 *Happy Birthday* ${tags}! 🎉\nWishing you a great year ahead.`,
        mentions: here,
      });
    } catch (err) {
      console.error(`[BIRTHDAY] ${_id}:`, err.message);
    }
  }
};

export { checkBirthdays, istToday, daysFor };

if (import.meta.main) {
  const { default: assert } = await import("node:assert");
  assert.equal(istToday(new Date("2026-12-31T18:30:00Z")), "2027-01-01"); // IST midnight
  assert.deepEqual(daysFor("2027-02-28"), ["02-28", "02-29"]);
  assert.deepEqual(daysFor("2028-02-28"), ["02-28"]);
  console.log("birthday ok");
  process.exit(0);
}
