import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PawPals",
    short_name: "PP",
    id: "/",
    start_url: "/",
    display: "standalone",
    icons: [
      { src: "/icons/pawpals-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/pawpals-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
