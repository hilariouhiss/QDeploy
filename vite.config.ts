import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

// Tauri drives this dev server on a fixed port.
export default defineConfig({
  plugins: [solid(), tailwindcss()],
  clearScreen: false,
  server: {
    // Tauri's devUrl must reach this server. On machines where localhost resolves
    // to ::1 first, Node binds the IPv6 loopback only, and the Tauri CLI (which
    // connects by TCP address) can wait forever; pin IPv4 on both sides.
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    // src-tauri/target holds the running exe; watching it spams EBUSY and blanks the webview.
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
