import type { Metadata } from "next";
import { Mukta } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";
import { cn } from "@/lib/utils";

const mukta = Mukta({
  variable: "--font-mukta",
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Salyan Mini Micro — Online Ticket Booking",
  description:
    "Book mini and micro bus tickets online from Salyan. Pay with eSewa, Khalti or Fonepay and get a QR ticket on your mobile.",
  icons: {
    icon: [{ url: "/favicon.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("h-full", "antialiased", mukta.variable, "font-sans")}>
      <body className="min-h-full flex flex-col font-sans">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
