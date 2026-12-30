"use strict";
// Consistent JSON error shape: { error: { code, message, details? } }
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (m, d) => new ApiError(400, "VALIDATION_ERROR", m, d);
const unauthorized = (m = "Authentication required") => new ApiError(401, "UNAUTHORIZED", m);
const forbidden = (m = "Insufficient permission") => new ApiError(403, "FORBIDDEN", m);
const notFound = (m = "Not found") => new ApiError(404, "NOT_FOUND", m);
const conflict = (m, d) => new ApiError(409, "CONFLICT", m, d);
module.exports = { ApiError, badRequest, unauthorized, forbidden, notFound, conflict };
