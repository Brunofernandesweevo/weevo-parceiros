import type { Metadata, Viewport } from "next";
import "./globals.css";

// As fontes vêm direto do Google Fonts. O next/font/google passou a quebrar a montagem na Vercel
// ("next/font/google queries have exactly one entry") ao baixar a JetBrains Mono.
const FONTES =
  "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;600&display=swap";

export const metadata: Metadata = {
  title: "Convites de Parceiros Weevo",
  description: "Convites e acompanhamento do canal de parceiros da Weevo",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONTES} />
      </head>
      <body>{children}</body>
    </html>
  );
}
