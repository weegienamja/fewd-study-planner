import express from "express";
import bcrypt from "bcrypt";
import { authenticate, issueToken } from "../middleware/auth.js";
import { createUser, findUser, getStudyTime, setStudyTime } from "../models/userModel.js";

const router = express.Router();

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
  if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 168 || Number(hours.toFixed(2)) !== hours)) {
    return res.status(400).json({ error: "Enter 0–168 hours with up to two decimal places, or clear the field." });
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
  const { username, password } = req.body;
  if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password) {
    return res.status(400).json({ error: "Enter a username and password." });
  }
  next();
});

router.post("/register", async (req, res) => {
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
    if (!user || !(await bcrypt.compare(req.body.password, user.password))) {
      return res.status(401).json({ error: "Invalid username or password." });
    }
    res.set("Cache-Control", "no-store");
    res.json({ token: issueToken(user._id) });
  } catch {
    res.status(500).json({ error: "Could not sign in." });
  }
});

export default router;
