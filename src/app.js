const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const pinoHttp = require("pino-http");
const env = require("./config/env");
const logger = require("./config/logger");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const noteRoutes = require("./routes/noteRoutes");
const adminRoutes = require("./routes/adminRoutes");
const postRoutes = require("./routes/postRoutes");
const { notFound, errorHandler } = require("./middleware/errors");

function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Behind a hosting proxy every request arrives from the proxy's address.
  // Trusting a fixed number of hops gives the rate limiter the real client IP
  // without letting clients spoof X-Forwarded-For.
  if (env.TRUST_PROXY) app.set("trust proxy", env.TRUST_PROXY);
  app.use(
    helmet({
      // Upgrading to https breaks plain-http local runs in some browsers.
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  // The bundled frontend is same-origin; CORS_ORIGIN only matters for other clients.
  app.use(
    cors({ origin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(",") : false }),
  );
  app.use(
    pinoHttp({
      logger,
      // Keep request logs short and never write tokens to the logs.
      serializers: {
        req: (req) => ({ method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  // Lets an uptime monitor check the app without touching the database.
  app.get("/api/health", (req, res) => res.json({ data: { status: "ok" } }));

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/notes", noteRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/posts", postRoutes);

  app.use(express.static(path.join(__dirname, "..", "public")));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
