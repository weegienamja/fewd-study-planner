import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

// A local run needs no configuration. A configured key can retain sessions across restarts.
const secret = process.env.JWT_SECRET || randomBytes(32);

export function issueToken(userId) {
  return jwt.sign({ userId }, secret, { algorithm: "HS256", expiresIn: "1h" });
}

export function authenticate(req, res, next) {
  try {
    const session = jwt.verify(req.headers.authorization, secret, { algorithms: ["HS256"] });
    if (typeof session.userId !== "string" || !session.userId) {
      return res.status(401).json({ error: "Please sign in again." });
    }
    req.userId = session.userId;
  } catch {
    return res.status(401).json({ error: "Please sign in again." });
  }
  next();
}
