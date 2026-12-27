import type { Metadata } from "next";

// Rooms are private and expire after 6 hours: keep them out of search results
export const metadata: Metadata = {
  title: "Room",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function RoomLayout({ children }: LayoutProps<"/room/[id]">) {
  return children;
}
