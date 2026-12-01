const express = require("express");
const { z } = require("zod");
const validate = require("../middleware/validate");
const { authenticate } = require("../middleware/auth");
const notes = require("../controllers/noteController");
const { idParams, paginationQuery, hasSomeField } = require("../utils/schemas");

const router = express.Router();

const title = z.string().trim().min(1, "Title is required").max(200);
const content = z.string().max(10000);

const newNote = z.strictObject({ title, content: content.default("") });
const noteChanges = hasSomeField(
  z.strictObject({ title: title.optional(), content: content.optional() }),
);

router.use(authenticate);

router.get("/", validate({ query: paginationQuery }), notes.listMine);
router.post("/", validate({ body: newNote }), notes.create);
router.get("/:id", validate({ params: idParams }), notes.getOne);
router.patch(
  "/:id",
  validate({ params: idParams, body: noteChanges }),
  notes.update,
);
router.delete("/:id", validate({ params: idParams }), notes.remove);

module.exports = router;
