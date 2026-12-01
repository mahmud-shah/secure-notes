const { MongoMemoryServer } = require("mongodb-memory-server");

module.exports = async () => {
  // TEST_MONGO_URI lets CI point at a real server instead of downloading mongod.
  if (process.env.TEST_MONGO_URI) {
    process.env.MONGO_URI = process.env.TEST_MONGO_URI;
    return;
  }
  const server = await MongoMemoryServer.create();
  globalThis.mongoServer = server;
  process.env.MONGO_URI = server.getUri();
};
