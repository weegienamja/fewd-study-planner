import express from "express";
import bcrypt from "bcrypt";
import { rateLimit } from "express-rate-limit";
import { authenticate, startSession, endSession } from "../middleware/auth.js";
import { createUser, findUser, getStudyTime, setStudyTime } from "../models/userModel.js";

import { demoEnabled } from "../demo.js";
import { limits } from "../../shared/validation.js";
const dummyHash = await bcrypt.hash("planner authentication timing check", 10);
const router = express.Router();

const throttle = (limit, skipSuccessfulRequests) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    skipSuccessfulRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many attempts. Please try again in 15 minutes." },
  });
router.get("/session", authenticate, (req, res) => res.json({ userId: req.userId }));
router.post("/logout", authenticate, endSession);
router.post("/login", throttle(10, true));
router.post("/register", throttle(6, false));

router.get("/me/study-time", authenticate, async (req, res) => {
  try {
    const user = await getStudyTime(req.userId);
    if (!user) return res.status(404).json({ error: "Account not found." });
    res.set("Cache-Control", "no-store").json({ weeklyHours: user.weeklyHours ?? null });
  } catch {
    res.status(500).json({ error: "Could not load weekly study time." });
  }
});

router.put("/me/study-time", authenticate, async (req, res) => {
  const hours = req.body?.weeklyHours;
  if (!req.body || Object.keys(req.body).length !== 1 || hours === undefined)
    return res.status(400).json({ error: "Supply weeklyHours." });
  if (
    hours !== null &&
    (!Number.isFinite(hours) || hours < 0 || hours > 168 || Number(hours.toFixed(2)) !== hours)
  ) {
    return res
      .status(400)
      .json({ error: "Enter 0–168 hours with up to two decimal places, or clear the field." });
  }
  try {
    const count = await setStudyTime(req.userId, hours);
    if (!count) return res.status(404).json({ error: "Account not found." });
    res.json({ weeklyHours: hours });
  } catch {
    res.status(500).json({ error: "Could not save weekly study time." });
  }
});

router.use((req, res, next) => {
  const { username, password } = req.body || {};
  if (
    Object.keys(req.body || {}).some((k) => !["username", "password"].includes(k)) ||
    typeof username !== "string" ||
    !username.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return res.status(400).json({ error: "Enter a username and password." });
  }
  if (Buffer.byteLength(password) > 72)
    return res.status(400).json({ error: "Use a password of up to 72 UTF-8 bytes." });
  next();
});

router.post("/register", async (req, res) => {
  if (
    req.body.username.trim() !== req.body.username ||
    req.body.username.length > limits.username ||
    req.body.username === "testuser"
  )
    return res
      .status(400)
      .json({ error: "Choose a different username of up to 80 characters without surrounding spaces." });
  const raw = req.body.password;
  if ([...raw].length < 15 || Buffer.byteLength(raw, "utf8") > 72 || new Set(raw.trim()).size < 2) {
    return res
      .status(400)
      .json({
        error:
          "Use a passphrase of at least 15 characters, up to 72 UTF-8 bytes, with more than one distinct character.",
      });
  }
  try {
    const password = await bcrypt.hash(req.body.password, 10);
    const user = await createUser({ username: req.body.username, password });
    res.status(201).json({ _id: user._id, username: user.username });
  } catch (err) {
    if (err.errorType === "uniqueViolated") return res.status(409).json({ error: "Username already in use." });
    res.status(500).json({ error: "Could not create the account." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const user = await findUser({ username: req.body.username });
    const matches = await bcrypt.compare(req.body.password, user?.password ?? dummyHash);
    if (!user || !matches || (!demoEnabled && user.username === "testuser")) {
      return res.status(401).json({ error: "Invalid username or password." });
    }
    res.set("Cache-Control", "no-store");
    await startSession(req, res, user._id);
    res.json({ userId: user._id });
  } catch {
    res.status(500).json({ error: "Could not sign in." });
  }
});

export default router;
