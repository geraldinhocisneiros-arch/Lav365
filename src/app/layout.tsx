import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LAV365",
  description: "Gestão das lavanderias LAV365",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#0b63c9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
