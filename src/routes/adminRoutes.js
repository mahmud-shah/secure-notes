const express = require("express");
const { z } = require("zod");
const validate = require("../middleware/validate");
const { authenticate, authorize } = require("../middleware/auth");
const notes = require("../controllers/noteController");
const { objectId, page, limit } = require("../utils/schemas");

const router = express.Router();

const allNotesQuery = z.strictObject({
  owner: objectId.optional(),
  page,
  limit,
});

router.use(authenticate, authorize("admin"));

// Read-only on purpose: admins can see every note but only edit their own via /api/notes.
router.get("/notes", validate({ query: allNotesQuery }), notes.listAll);

module.exports = router;
