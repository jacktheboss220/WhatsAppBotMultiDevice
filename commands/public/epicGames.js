const handler = async (sock, msg, from, args, msgInfoObj) => {
  const { sendMessageWTyping } = msgInfoObj;

  try {
    const response = await fetch(
      "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=IN&allowCountries=IN",
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch data: ${response.status}`);
    }

    const data = await response.json();
    const now = Date.now();

    // Epic encodes a 100% off offer as discountPercentage 0. Upcoming games still show full price.
    const elements = data.data.Catalog.searchStore.elements;
    const freeOffers = (key) =>
      elements
        .flatMap((game) =>
          (game.promotions?.[key] || [])
            .flatMap((group) => group.promotionalOffers || [])
            .filter((offer) => offer.discountSetting?.discountPercentage === 0)
            .map((offer) => ({
              title: game.title,
              startTs: new Date(offer.startDate).getTime(),
              endTs: new Date(offer.endDate).getTime(),
            })),
        )
        .sort((a, b) => a.startTs - b.startTs);

    const freeGames = freeOffers("promotionalOffers").filter(
      (o) => o.startTs <= now && o.endTs >= now,
    );
    const upcomingGames = freeOffers("upcomingPromotionalOffers").filter((o) => o.startTs > now);

    if (freeGames.length === 0 && upcomingGames.length === 0) {
      return sendMessageWTyping(
        from,
        { text: "😔 No free games available on Epic Games Store right now. Check back later!" },
        { quoted: msg },
      );
    }

    const fmt = (ts) =>
      new Date(ts).toLocaleString("en-US", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

    // Format the response
    let message = "*FREE EPIC GAMES*\n\n";
    message += "━━━━━━━━━━━━━━━━━━━━\n\n";

    if (freeGames.length === 0) message += "_None free right now._\n\n";
    freeGames.forEach((game, index) => {
      // Calculate time remaining
      const timeLeft = game.endTs - now;
      const daysLeft = Math.floor(timeLeft / (1000 * 60 * 60 * 24));
      const hoursLeft = Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutesLeft = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));

      message += `*${index + 1}. ${game.title}*\n`;
      message += `⏰ Free until: ${fmt(game.endTs)}\n`;
      message += `⌛ Time left: ${daysLeft}d ${hoursLeft}h ${minutesLeft}m\n`;
      message += `\n`;
    });

    if (upcomingGames.length) {
      message += "*UPCOMING FREE GAMES*\n\n";
      upcomingGames.forEach((game, index) => {
        message += `*${index + 1}. ${game.title}*\n`;
        message += `📅 Free: ${fmt(game.startTs)} – ${fmt(game.endTs)}\n\n`;
      });
    }

    message += "━━━━━━━━━━━━━━━━━━━━\n";
    message += "🔗 Claim at: epicgames.com/en-US/free-games\n";
    message += "\n_Hurry up and claim your free games!_ 🎁";

    return sendMessageWTyping(from, { text: message }, { quoted: msg });
  } catch (error) {
    console.error("Epic Games error:", error);
    return msgInfoObj.fail("Couldn't get the Epic Games list. Try again.");
  }
};

export default () => ({
  cmd: ["epicgames", "epic", "freegames"],
  desc: "Show the games currently free on the Epic Games Store.",
  usage: "epicgames | epic | freegames",
  handler,
});
