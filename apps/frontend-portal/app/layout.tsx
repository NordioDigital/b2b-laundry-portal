import type { Metadata } from "next";
import { Manrope, JetBrains_Mono } from "next/font/google";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TvättService Portal",
  description:
    "Customer and operations portal for TvättService i Helsingborg — Öresund region.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${manrope.variable} ${jetbrains.variable}`}>
      <body>
        <LangProvider initial="EN">{children}</LangProvider>
      </body>
    </html>
  );
}
