const express = require("express");
const { z } = require("zod");
const validate = require("../middleware/validate");
const { authenticate, authorize } = require("../middleware/auth");
const users = require("../controllers/userController");
const s = require("../utils/schemas");

const router = express.Router();
const adminOnly = authorize("admin");

const profileChanges = s.hasSomeField(
  z.strictObject({
    name: s.name.optional(),
    interests: s.interests.optional(),
  }),
);

const accountDeletion = z.strictObject({
  password: z.string().min(1, "Enter your password to confirm").max(200),
});

const newUser = z.strictObject({
  name: s.name,
  email: s.email,
  password: s.password,
  role: s.role.default("user"),
  interests: s.interests.default([]),
});

const userChanges = s.hasSomeField(
  z.strictObject({
    name: s.name.optional(),
    email: s.email.optional(),
    password: s.password.optional(),
    role: s.role.optional(),
    interests: s.interests.optional(),
  }),
);

const interestQuery = z.strictObject({
  interest: s.interest.optional(),
  page: s.page,
  limit: s.limit,
});

router.use(authenticate);

router.get("/me", users.getMe);
router.patch("/me", validate({ body: profileChanges }), users.updateMe);
router.delete("/me", validate({ body: accountDeletion }), users.removeMe);

// Registered before /:id so "by-interest" isn't treated as an id.
router.get(
  "/by-interest",
  adminOnly,
  validate({ query: interestQuery }),
  users.byInterest,
);

// Posts are public, so any signed-in user can read anyone's.
router.get(
  "/:id/posts",
  validate({ params: s.idParams, query: s.paginationQuery }),
  users.posts,
);

router.get("/", adminOnly, validate({ query: s.paginationQuery }), users.list);
router.post("/", adminOnly, validate({ body: newUser }), users.create);
router.get("/:id", adminOnly, validate({ params: s.idParams }), users.getOne);
router.patch(
  "/:id",
  adminOnly,
  validate({ params: s.idParams, body: userChanges }),
  users.update,
);
router.delete(
  "/:id",
  adminOnly,
  validate({ params: s.idParams }),
  users.remove,
);

module.exports = router;
