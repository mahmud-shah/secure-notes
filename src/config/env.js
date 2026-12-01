const { z } = require("zod");

require("dotenv").config({ quiet: true });

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535),
  MONGO_URI: z
    .string()
    .startsWith("mongodb", "must be a mongodb:// or mongodb+srv:// URI"),
  JWT_SECRET: z.string().min(32, "must be at least 32 characters"),
  // jsonwebtoken reads a numeric string as milliseconds, so plain numbers become seconds.
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]?$/, "use a value like 3600, 15m, 12h or 7d")
    .transform((value) => (/^\d+$/.test(value) ? Number(value) : value)),
  CORS_ORIGIN: z.string().optional(),
  // How many proxies sit in front of the app (1 on Render, Railway, Heroku).
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).optional(),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .optional(),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  const problems = result.error.issues
    .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  console.error(
    `Invalid environment configuration:\n${problems}\nSee .env.example.`,
  );
  process.exit(1);
}

module.exports = result.data;
