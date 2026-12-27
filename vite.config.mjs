import { loadEnv } from "vite";
import tailwind from "@tailwindcss/vite";

export default {
  plugins: [
    tailwind({ optimize: false }),
    {
      name: "local-preview",
      apply: "serve",
      async configureServer(server) {
        const env = loadEnv(server.config.mode, server.config.envDir, "SKIDDLE_API_KEY");
        if (env.SKIDDLE_API_KEY) process.env.SKIDDLE_API_KEY = env.SKIDDLE_API_KEY;
        const { render } = await import("./server/scrapers/browser.mjs");
        const { handlePreview } =
          await import("./netlify/functions/preview.mjs");
        server.middlewares.use(
          "/.netlify/functions/preview",
          async (req, res) => {
            if (req.method !== "POST") {
              res.writeHead(405).end();
              return;
            }
            try {
              const request = new Request("http://localhost/preview", {
                method: "POST",
                headers: { authorization: req.headers.authorization || "" },
                body: req,
                duplex: "half",
              });
              const response = await handlePreview(request, render);
              res.writeHead(response.status, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
              });
              res.end(
                (await response.text()) ||
                  JSON.stringify({ error: "Please sign in again" }),
              );
            } catch {
              res
                .writeHead(502)
                .end(JSON.stringify({ error: "Preview unavailable" }));
            }
          },
        );
      },
    },
  ],
  build: {
    minify: false,
    cssMinify: false,
  },
};
