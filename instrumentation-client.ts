import { initBotId } from "botid/client/core";

// Vercel BotID: the browser attaches a challenge to these requests, which the route checks
// with checkBotId() (lib/api/bot.ts). Add every new write route here.
initBotId({
  protect: [{ path: "/api/bookings", method: "POST" }],
});
