import { GalleryPage } from "@/components/admin/gallery/GalleryPage";

// Client-auth-gated admin page (see admin/layout.tsx).
export const instant = false;

export const metadata = { title: "Gallery" };

export default function Page() {
  return <GalleryPage />;
}
