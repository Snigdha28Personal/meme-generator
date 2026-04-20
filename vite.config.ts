import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  // Serve files from ./Assets at the site root (e.g. /Monkey-Puppet.jpg).
  publicDir: "Assets",
});
