import express from "express";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { demoEnabled, disableDemoSessions } from "./demo.js";
import { findUser } from "./models/userModel.js";
import { seedDemo } from "./db/seed.js";
import { sessionDB, taskDB } from "./db/database.js";
import taskRoutes from "./routes/tasks.js";
import userRoutes from "./routes/users.js";

const app = express();
const server = createServer(app);
const client = resolve(import.meta.dirname, "../study-planner-frontend");
const port = Number(process.env.PORT || 5173);

app.disable("x-powered-by");
const origin = process.env.PLANNER_ORIGIN && new URL(process.env.PLANNER_ORIGIN).origin;
if (process.env.TRUST_LOCAL_PROXY === "1") app.set("trust proxy", "loopback");
app.use((req, res, next) => {
  const expectedHost = origin ? new URL(origin).hostname : null;
  if (
    expectedHost ? req.hostname !== expectedHost : !["localhost", "127.0.0.1", "[::1]"].includes(req.hostname)
  ) {
    return res.status(403).json({ error: "Use the configured planner address." });
  }
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
  if (!process.argv.includes("--dev"))
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
  next();
});
app.get("/api/config", (req, res) => res.json({ demo: demoEnabled }));
app.use("/api", cookieParser());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const crossSite = req.get("sec-fetch-site") === "cross-site";
  const navigating = req.get("sec-fetch-mode") === "navigate" || req.get("accept")?.includes("text/html");
  if (req.method === "GET" && (crossSite || navigating))
    return res.status(401).json({ error: "Open the planner to access account data." });
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && crossSite)
    return res.status(403).json({ error: "Use the planner from its own site." });
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("content-length") > 0 &&
    !req.is("application/json")
  )
    return res.status(415).json({ error: "Send application/json." });
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("origin") &&
    req.get("origin") !== (origin || req.protocol + "://" + req.get("host"))
  ) {
    return res.status(403).json({ error: "Use the planner from its own site." });
  }
  next();
});
app.use("/api", express.json({ limit: "32kb" }));
app.use("/api/users", userRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api", (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status === 413 ? 413 : err.status === 400 ? 400 : 500;
  if (status === 500) console.error("API request failed", err.message);
  res
    .status(status)
    .json({
      error:
        status === 413
          ? "Reduce the size of the request."
          : status === 400
            ? "Send a valid JSON request."
            : "The server could not complete the request.",
    });
});
app.use("/api", (req, res) => res.status(404).json({ error: "Unknown API route." }));

if (process.argv.includes("--dev")) {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    root: client,
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: { allow: [client, resolve(client, "../node_modules"), resolve(client, "../shared")] },
    },
  });
  app.use(vite.middlewares);
} else {
  const dist = resolve(client, "dist");
  app.use(express.static(dist));
  app.get("*", (req, res) => res.sendFile(resolve(dist, "index.html")));
}

await sessionDB.ensureIndex({ fieldName: "expiresAt", expireAfterSeconds: 0 });
await taskDB.ensureIndex({ fieldName: "userId" });
await taskDB.ensureIndex({ fieldName: "deletedAt", expireAfterSeconds: 7 * 86400, sparse: true });
if (demoEnabled) await seedDemo();
else disableDemoSessions((await findUser({ username: "testuser" }))?._id);
server.listen(port, "127.0.0.1", () =>
  console.log(`Study planner is running at http://127.0.0.1:${server.address().port}`),
);
