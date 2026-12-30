"use strict";
const { ApiError } = require("../utils/errors");
function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(payload);
}
function handleError(res, err) {
  if (err instanceof ApiError) {
    return sendJson(res, err.status, {
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  }
  console.error(err);
  return sendJson(res, 500, { error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } });
}
module.exports = { sendJson, handleError };
