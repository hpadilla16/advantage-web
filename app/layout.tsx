import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Advantage — booking concept",
  description: "Concept build of the Advantage Rent A Car site and booking engine.",
  // Pre-launch concept: keep every page out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
