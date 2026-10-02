import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

const display = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
});

const mono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Anna – magyar AI telefonos recepciós | Dendora Demo Dent (fiktív demó)",
  description:
    "Hívd fel Annát, a Dendora Demo Dent magyarul beszélő AI recepciósát: időpontfoglalás, nyitvatartás, GYIK. Fiktív demó, nem valódi rendelő – készítette: Dendora.",
};

export const viewport: Viewport = {
  themeColor: "#f6f3ed",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="hu" className={`${sans.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
