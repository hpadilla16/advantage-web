import "server-only";
import { timeZoneOf } from "@/lib/geo";
import { getTsd } from "@/lib/tsd";
import type { ManageDeps } from "./manage";

/** The live wiring for lib/booking/manage.ts: TSD, and each offered location's time zone. */
export function manageDeps(): ManageDeps {
  const tsd = getTsd();
  return {
    client: tsd.client,
    directory: tsd.directory,
    timeZoneFor: async (id) => {
      const l = (await tsd.locations()).find((x) => x.id === id);
      return l ? timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes }) : undefined;
    },
  };
}
