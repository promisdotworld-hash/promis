import type { MetadataRoute } from "next";

/** Lets a phone add Promis to its home screen and open it full screen, without browser chrome. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Promis", short_name: "Promis", description: "Describe a game. Promis builds it, you play it and publish it.",
    start_url: "/", scope: "/", display: "standalone", orientation: "portrait", background_color: "#050505", theme_color: "#050505",
    icons: [{ src: "/app-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png" }, { src: "/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "New project", url: "/" }, { name: "Your projects", url: "/projects" }],
  };
}
