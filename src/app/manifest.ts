import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AP IMPORTADOS · Estoque",
    short_name: "AP Importados",
    description: "Entrada, baixa e busca dos produtos dos lotes",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#593e1c",
    theme_color: "#593e1c",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192-v2.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512-v2.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
