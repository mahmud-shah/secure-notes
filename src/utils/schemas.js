const { z } = require("zod");

const MAX_LIMIT = 50;

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Not a valid id");

const idParams = z.strictObject({ id: objectId });

const page = z.coerce.number().int().min(1).default(1);

// Large limits are clamped rather than rejected so a client asking for 500
// still gets a useful page back.
const limit = z.coerce
  .number()
  .int()
  .min(1)
  .default(10)
  .transform((value) => Math.min(value, MAX_LIMIT));

const paginationQuery = z.strictObject({ page, limit });

const interest = z.string().trim().toLowerCase().min(1).max(40);

const interests = z
  .array(interest)
  .transform((list) => [...new Set(list)])
  .refine((list) => list.length <= 20, "No more than 20 interests");

const name = z.string().trim().min(1, "Name is required").max(80);

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address"));

const role = z.enum(["user", "admin"]);

// bcrypt ignores everything past 72 bytes, so longer passwords would give a
// false sense of strength.
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72);

// For PATCH bodies: an empty object is almost certainly a client bug.
function hasSomeField(schema) {
  return schema.refine(
    (body) => Object.keys(body).length > 0,
    "Send at least one field to change",
  );
}

module.exports = {
  objectId,
  idParams,
  page,
  limit,
  paginationQuery,
  interest,
  interests,
  name,
  email,
  role,
  password,
  hasSomeField,
};
