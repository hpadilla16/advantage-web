import { initBotId } from "botid/client/core";

// Vercel BotID: the browser attaches a challenge to these requests, which the route checks
// with checkBotId() (lib/api/bot.ts). Add every new write route, and any route that runs a live
// TSD search, here.
initBotId({
  protect: [
    { path: "/api/bookings", method: "POST" },
    { path: "/api/rates", method: "GET" },
    { path: "/api/manage/lookup", method: "POST" },
    { path: "/api/manage/cancel", method: "POST" },
    { path: "/api/affiliates", method: "POST" },
  ],
});
