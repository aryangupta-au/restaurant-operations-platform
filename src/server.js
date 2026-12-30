"use strict";
const config = require("./config");
const { createApp } = require("./app");
const { server } = createApp();
server.listen(config.port, () => {
  console.log(`restaurant-operations-platform API on http://localhost:${config.port}`);
  console.log("Synthetic demo data only. Try GET /health, then POST /api/auth/login.");
});
