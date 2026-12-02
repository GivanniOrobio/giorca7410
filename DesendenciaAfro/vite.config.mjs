import { defineConfig } from "vite";

export default defineConfig({
    publicDir: "assets",
    build: {
        rollupOptions: {
            input: {
                index: "index.html"
            }
        }
    }
});