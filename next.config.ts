import type { NextConfig } from "next";

/** URLs of earlier versions of the site that search engines and old links still point to. */
const MOVED: Record<string, string> = {
  "/about": "/",
  "/life": "/experience/hobby",
  "/projects/:id": "/experience/projects",
  "/experience/snowboard": "/experience/hobby",
  "/experience/piano": "/experience/hobby",
  "/experience/books": "/experience/hobby",
  "/experience/composition": "/experience/music",
  "/experience/marimba": "/experience/music",
  "/experience/guitars": "/experience/music",
  "/experience/workshops": "/experience/teaching",
};

const nextConfig: NextConfig = {
  allowedDevOrigins: ["test.hychen.space"],
  async redirects() {
    return Object.entries(MOVED).map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default nextConfig;
