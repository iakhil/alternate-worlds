import "dotenv/config";
import express from "express";
import { resolve } from "node:path";
import { createServer as createHttpServer } from "node:http";
import { createApp } from "./app.js";

const app = createApp({
  apiKey: process.env.OPENAI_API_KEY,
  origin: process.env.APP_ORIGIN,
});
const server = createHttpServer(app);
if (process.env.NODE_ENV === "production") {
  app.use(express.static(resolve("dist")));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { server } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3005);
const host = process.env.HOST || "127.0.0.1";
server.on("error", (error) => {
  console.error(`Cannot start the server: ${error.message}`);
  process.exit(1);
});
server.listen(port, host, () =>
  console.log(`Alternate Worlds is ready at http://${host}:${port}`),
);
