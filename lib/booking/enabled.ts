/**
 * Online booking switch. On in mock mode, so test builds show the whole flow; off in live mode
 * unless BOOKING_ENABLED=true, so real bookings only start once TSD has given us a test location
 * and Advantage has signed off. BOOKING_ENABLED=false turns it off everywhere.
 */
export function bookingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.BOOKING_ENABLED === "true") return true;
  if (env.BOOKING_ENABLED === "false") return false;
  return (env.TSD_MODE ?? "mock") !== "live";
}
