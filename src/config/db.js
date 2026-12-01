const mongoose = require("mongoose");
const env = require("./env");

// Building indexes on startup is handy locally but can block a production
// deploy on a large collection, so production uses `npm run indexes:sync`.
async function connectDb(uri = env.MONGO_URI) {
  await mongoose.connect(uri, { autoIndex: env.NODE_ENV === "development" });
}

function disconnectDb() {
  return mongoose.disconnect();
}

module.exports = { connectDb, disconnectDb };
