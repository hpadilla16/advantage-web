import { redirect } from "next/navigation";

// Until the Phase A app replaces it, the root opens the clickable v6 prototype.
export default function Home() {
  redirect("/prototype");
}
