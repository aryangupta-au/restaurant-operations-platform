"use strict";
const { badRequest } = require("../utils/errors");
// Reads the request body. JSON by default; text/csv bodies are passed
// through as { __raw } for the import endpoint. 1 MB cap.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) { reject(badRequest("Request body too large (1 MB limit)")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      const type = String(req.headers["content-type"] || "");
      if (type.includes("text/csv") || type.includes("text/plain")) return resolve({ __raw: raw });
      try { resolve(JSON.parse(raw)); }
      catch { reject(badRequest("Request body is not valid JSON")); }
    });
    req.on("error", reject);
  });
}
module.exports = { readBody };
