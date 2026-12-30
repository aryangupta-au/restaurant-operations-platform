"use strict";
const crypto = require("node:crypto");
// Passwords are hashed with scrypt (node:crypto) and a per-user random salt,
// stored as "scrypt:<saltHex>:<hashHex>". Session tokens are opaque random
// values; only their SHA-256 hash is kept server-side, so a store leak does
// not hand out usable tokens.
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}
function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
module.exports = { hashPassword, verifyPassword, hashToken };
