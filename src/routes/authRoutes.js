const express = require("express");
const rateLimit = require("express-rate-limit");
const { z } = require("zod");
const validate = require("../middleware/validate");
const auth = require("../controllers/authController");
const { name, email, password } = require("../utils/schemas");

const router = express.Router();

// Slows down password guessing and mass sign-ups from a single address.
router.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: { message: "Too many attempts. Try again in a few minutes." },
      });
    },
  }),
);

// No role field: a strict schema rejects it, so everyone who signs up is a plain user.
const registerBody = z.strictObject({ name, email, password });

const loginBody = z.strictObject({
  email,
  password: z.string().min(1, "Password is required").max(200),
});

router.post("/register", validate({ body: registerBody }), auth.register);
router.post("/login", validate({ body: loginBody }), auth.login);

module.exports = router;
