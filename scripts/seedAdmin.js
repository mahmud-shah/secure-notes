const { z } = require("zod");
const { connectDb, disconnectDb } = require("../src/config/db");
const User = require("../src/models/User");
const { hashPassword } = require("../src/services/authService");
const { name, email, password } = require("../src/utils/schemas");

const adminEnv = z.object({
  ADMIN_NAME: name,
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD: password,
});

async function main() {
  const parsed = adminEnv.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  ${i.path[0]}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in .env:\n${problems}`,
    );
  }
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = parsed.data;

  await connectDb();
  // Make sure the unique email index exists even if indexes:sync hasn't run yet.
  await User.createIndexes();

  const existing = await User.findOne({ email: ADMIN_EMAIL }, "role").lean();
  if (existing) {
    if (existing.role !== "admin") {
      await User.updateOne({ _id: existing._id }, { $set: { role: "admin" } });
      console.log(
        `${ADMIN_EMAIL} already existed and is now an admin. Password left unchanged.`,
      );
    } else {
      console.log(`${ADMIN_EMAIL} is already an admin. Nothing to do.`);
    }
    return;
  }

  await User.create({
    name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    passwordHash: await hashPassword(ADMIN_PASSWORD),
    role: "admin",
  });
  console.log(`Created admin ${ADMIN_EMAIL}`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
