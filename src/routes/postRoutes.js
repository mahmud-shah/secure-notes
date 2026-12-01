const express = require("express");
const { z } = require("zod");
const validate = require("../middleware/validate");
const { authenticate } = require("../middleware/auth");
const posts = require("../controllers/postController");
const { idParams } = require("../utils/schemas");

const router = express.Router();

const newPost = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(200),
  body: z.string().trim().min(1, "Write something first").max(10000),
});

router.use(authenticate);

router.post("/", validate({ body: newPost }), posts.create);
router.delete("/:id", validate({ params: idParams }), posts.remove);

module.exports = router;
