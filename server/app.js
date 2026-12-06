import express from "express";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { seedDemo } from "./db/seed.js";
import { taskDB } from "./db/database.js";
import taskRoutes from "./routes/tasks.js";
import userRoutes from "./routes/users.js";

const app = express();
const server = createServer(app);
const client = resolve(import.meta.dirname, "../study-planner-frontend");
const port = Number(process.env.PORT || 5173);

app.disable("x-powered-by");
app.use("/api", cookieParser());
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("origin") &&
      req.get("origin") !== req.protocol + "://" + req.get("host")) {
    return res.status(403).json({ error: "Use the planner from its own site." });
  }
  next();
});
app.use("/api", express.json({ limit: "32kb" }));
app.use("/api/users", userRoutes);
app.use("/api/tasks", taskRoutes);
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

await taskDB.ensureIndex({ fieldName: "userId" });
await seedDemo();
server.listen(port, "127.0.0.1", () => console.log(`Study planner is running at http://127.0.0.1:${server.address().port}`));
