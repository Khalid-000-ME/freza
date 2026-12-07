import { SmoothScroll } from "@/components/motion/SmoothScroll";
import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { DevnetBanner } from "@/components/DevnetBanner";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { BRAND } from "@/config/brand";
import { Providers } from "./providers";

/* One family, as in the design reference: Inter for headings, text and figures
   (tabular where numbers update). Geist Mono is kept only for hashes and keys. */
const sans = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const code = Geist_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Freza — freeze the fare", template: "%s · Freza" },
  description:
    "Freeze a flight fare before it rises, for a small fee. Each hold is a ladder of pm-AMM " +
    "binary markets on Solana, settled from a signed, published fare observation.",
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
    title: "Freza — freeze the fare",
    description: BRAND.tagline,
    siteName: "Freza",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: BRAND.name, description: BRAND.tagline },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${code.variable}`}>
      <body className="font-sans">
        <Providers>
          <SmoothScroll />
          <DevnetBanner />
          <Navbar />
          {children}
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
