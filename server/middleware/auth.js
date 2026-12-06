import { disabledDemoId } from "../demo.js";
import { createHash, randomBytes } from "node:crypto";
import { sessionDB } from "../db/database.js";

const cookie = "study_planner_session";
const hour = 60 * 60 * 1000;
const digest = (value) => createHash("sha256").update(value).digest("hex");

function options(req) {
  return {
    httpOnly: true,
    sameSite: "strict",
    path: "/api",
    secure: req.secure || process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "1",
  };
}

export async function startSession(req, res, userId) {
  const value = randomBytes(32).toString("base64url");
  await sessionDB.remove({ expiresAt: { $lte: new Date() } }, { multi: true });
  await sessionDB.insert({ _id: digest(value), userId, expiresAt: new Date(Date.now() + hour) });
  if (typeof req.cookies[cookie] === "string") await sessionDB.remove({ _id: digest(req.cookies[cookie]) });
  res.cookie(cookie, value, { ...options(req), maxAge: hour });
}

export async function authenticate(req, res, next) {
  try {
    const value = req.cookies[cookie];
    const session =
      typeof value === "string" &&
      (await sessionDB.findOne({ _id: digest(value), expiresAt: { $gt: new Date() } }));
    const expected = req.get("X-Planner-Account");
    if (!session || session.userId === disabledDemoId || (expected && session.userId !== expected)) {
      return res.status(401).json({ error: "Please sign in again." });
    }
    req.userId = session.userId;
    req.sessionId = session._id;
    next();
  } catch (err) {
    next(err);
  }
}

export async function endSession(req, res, next) {
  try {
    await sessionDB.remove({ _id: req.sessionId });
    res.clearCookie(cookie, options(req)).json({ signedOut: true });
  } catch (err) {
    next(err);
  }
}
