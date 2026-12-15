import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppFooter } from "@/components/AppFooter";

export const metadata: Metadata = {
  title: "Espaço CEREJA | Reservas",
  description:
    "Reserva de espaços do Espaço CEREJA - Igreja Adventista do Sétimo Dia de Assis Chateaubriand",
  manifest: "/manifest.webmanifest",
  applicationName: "Espaço CEREJA",
  appleWebApp: {
    capable: true,
    title: "Espaço CEREJA",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#054C78",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-dvh flex-col">
        {children}
        <AppFooter />
      </body>
    </html>
  );
}
