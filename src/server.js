const env = require("./config/env");
const logger = require("./config/logger");
const { connectDb, disconnectDb } = require("./config/db");
const createApp = require("./app");

async function start() {
  await connectDb();
  logger.info("Connected to MongoDB");

  const server = createApp().listen(env.PORT, () => {
    logger.info(`Listening on http://localhost:${env.PORT}`);
  });

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} received, shutting down`);

    // If open connections keep the server from closing, give up after 10 seconds.
    setTimeout(() => process.exit(1), 10_000).unref();

    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  logger.fatal({ err }, "Failed to start");
  process.exit(1);
});
