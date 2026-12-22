import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
const server = {
  host: "127.0.0.1",
  port: Number(process.env.WEB_PORT ?? 5173),
  // the API checks the Origin header against APP_ORIGIN, so a different port must not be picked silently
  strictPort: true,
  proxy: { "/api": api },
};

export default defineConfig({ plugins: [react()], server, preview: server });
