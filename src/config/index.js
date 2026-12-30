"use strict";
// Central configuration. Everything has a safe local-demo default so the
// project runs with zero setup; real deployments override via environment.
module.exports = {
  port: Number(process.env.PORT || 3000),
  authSecret: process.env.AUTH_SECRET || "local-demo-secret-change-me",
  sessionTtlSeconds: 8 * 60 * 60,
  // Australian GST is 10%. Menu prices are GST-inclusive, as required for
  // consumer-facing pricing in Australia; the GST component of a total is
  // total / 11.
  gstRate: 0.10,
  currency: "AUD",
  timezone: "Australia/Melbourne",
  defaultReservationMinutes: 90,
  // A kitchen ticket breaches its SLA once it is still unfinished this many
  // minutes after its promised ready time.
  kitchenSlaGraceMinutes: 5,
};
