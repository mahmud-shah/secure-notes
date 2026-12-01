const mongoose = require("mongoose");
const { connectDb, disconnectDb } = require("../src/config/db");
require("../src/models/User");
require("../src/models/Note");
require("../src/models/Post");

// Builds the indexes declared in the schemas and drops any that aren't declared,
// so production matches the models exactly. Run this on deploy since autoIndex is off there.
async function main() {
  await connectDb();
  const dropped = await mongoose.syncIndexes();

  for (const [model, names] of Object.entries(dropped)) {
    const indexes = await mongoose.model(model).listIndexes();
    console.log(`${model}: ${indexes.map((index) => index.name).join(", ")}`);
    if (names.length) console.log(`  dropped: ${names.join(", ")}`);
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
