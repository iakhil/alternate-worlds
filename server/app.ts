import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import OpenAI, { toFile } from "openai";
import {
  getAircraft,
  guideInstructions,
  parseGuideRequest,
} from "../shared/aircraft.js";
import { narrate } from "./voice.js";

export function createApp(
  options: { apiKey?: string; origin?: string; client?: OpenAI } = {},
) {
  const app = express();
  app.disable("x-powered-by");
  const apiKey = options.apiKey?.trim();
  const client =
    options.client ??
    (apiKey ? new OpenAI({ apiKey, timeout: 30000, maxRetries: 1 }) : null);
  app.use("/api", (_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });
  app.get("/api/status", (_req, res) =>
    res.json({ ai: Boolean(client), voice: Boolean(apiKey) }),
  );
  app.use("/api", (req, res, next) => {
    // Same-origin browser requests only. This is CSRF protection, not user auth.
    const origin = req.get("origin");
    const expected = options.origin || `${req.protocol}://${req.get("host")}`;
    if (
      (origin && origin !== expected) ||
      req.get("sec-fetch-site") === "cross-site"
    ) {
      res.status(403).json({ error: "Use the guide from the exhibit page." });
      return;
    }
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 20,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "The guide needs a moment. Try again in a minute." },
    }),
  );
  app.use("/api", express.json({ limit: "24kb" }));
  app.post("/api/guide", async (req, res) => {
    let input;
    try {
      input = parseGuideRequest(req.body);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const selected = getAircraft(input.aircraftId)!;
    const stop = selected.stops.find((item) => item.id === input.stopId)!;
    if (!client) {
      res.json({
        text:
          input.mode === "describe"
            ? stop.narration
            : `You're in the scripted preview. Add OPENAI_API_KEY on the server to ask your own questions. Here's the exhibit note for this stop: ${stop.narration}`,
        mode: "scripted",
        source: selected.source,
      });
      return;
    }
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      const response = await client.responses.create(
        {
          model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
          instructions: guideInstructions(input),
          input: [...input.history, { role: "user", content: input.question }],
          max_output_tokens: 600,
          store: false,
        },
        { signal: abort.signal },
      );
      if (!response.output_text?.trim())
        throw new Error("Empty guide response");
      res.json({
        text: response.output_text,
        mode: "ai",
        source: selected.source,
      });
    } catch {
      if (!res.destroyed)
        res
          .status(502)
          .json({
            error:
              "The AI guide is unavailable. Check the server API key, model access, and quota. The scripted tour still works.",
          });
    }
  });
  app.post("/api/narrate", async (req, res) => {
    const text = req.body?.text;
    if (typeof text !== "string" || !text.trim() || text.length > 2000) {
      res
        .status(400)
        .json({ error: "Narration must contain 1 to 2,000 characters." });
      return;
    }
    if (!apiKey) {
      res
        .status(503)
        .json({
          error:
            "AI voice needs a server API key. Device narration may still be available.",
        });
      return;
    }
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      const wav = await narrate(
        text,
        apiKey,
        process.env.OPENAI_VOICE_MODEL || "gpt-realtime-2.1-mini",
        abort.signal,
      );
      res.type("audio/wav").send(wav);
    } catch {
      if (!res.destroyed)
        res
          .status(502)
          .json({
            error: "AI voice is unavailable. Captions are still available.",
          });
    }
  });
  app.post(
    "/api/transcribe",
    express.raw({
      type: ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"],
      limit: "4mb",
    }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || !req.body.length) {
        res.status(400).json({ error: "Send a short audio recording." });
        return;
      }
      if (!client) {
        res
          .status(503)
          .json({
            error: "Voice questions need OPENAI_API_KEY on the server.",
          });
        return;
      }
      const mime = req.get("content-type")?.split(";")[0] || "audio/webm";
      const extension = mime.split("/")[1];
      try {
        const transcript = await client.audio.transcriptions.create({
          model: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-transcribe",
          file: await toFile(req.body, `question.${extension}`, { type: mime }),
        });
        res.json({ text: transcript.text });
      } catch {
        res
          .status(502)
          .json({
            error:
              "Could not transcribe that recording. Try typing your question.",
          });
      }
    },
  );
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Unknown API endpoint." }),
  );
  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status =
      error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
    res
      .status(status)
      .json({
        error:
          status === 413
            ? "That request is too large."
            : status === 400
              ? "Invalid request body."
              : "The server could not process that request.",
      });
  };
  app.use(handleError);
  return app;
}
