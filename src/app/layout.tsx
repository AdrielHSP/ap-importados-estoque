import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/Auth";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "AP IMPORTADOS · Estoque",
  description: "Controle de estoque dos lotes: entrada, baixa e busca",
  applicationName: "AP Importados",
  appleWebApp: { capable: true, title: "AP Importados", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1f2a37",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <Suspense>
            <Shell>{children}</Shell>
          </Suspense>
        </AuthProvider>
      </body>
    </html>
  );
}
