import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist_Mono, Raleway } from "next/font/google";
import "./globals.css";
import { DevnetBanner } from "@/components/DevnetBanner";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { BRAND } from "@/config/brand";
import { Providers } from "./providers";

/* Display face. Geist Pixel is first in the house order, but a pixel face
   undercuts a page about locking money, so the next one that suits wins. */
const display = Raleway({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const sans = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

/* Tabular figures for prices, premiums, hashes. */
const mono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Freza — freeze the price", template: "%s · Freza" },
  description:
    "Freeze a flight fare or the amount your family receives, for a small fee. " +
    "Each lock is a ladder of pm-AMM binary markets on Solana, settled from Pyth or a published signed observation.",
  applicationName: "Freza",
  metadataBase: new URL("https://freza.app"),
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
    ],
    apple: "/apple-icon",
  },
  openGraph: {
    title: "Freza — freeze the price",
    description: BRAND.tagline,
    siteName: "Freza",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: BRAND.name, description: BRAND.tagline },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        <Providers>
          <DevnetBanner />
          <Navbar />
          {children}
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
