const mongoose = require("mongoose");

function normalizeInterests(values) {
  if (!Array.isArray(values)) return values;
  const cleaned = values
    .map((value) => String(value).trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(cleaned)];
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    interests: {
      type: [String],
      default: [],
      set: normalizeInterests,
      validate: {
        validator: (list) => list.length <= 20,
        message: "No more than 20 interests",
      },
    },
  },
  { timestamps: true, versionKey: false },
);

// Login lookup and the duplicate-email guard on register/create/update.
userSchema.index({ email: 1 }, { unique: true });
// Multikey index for the ?interest= filter in the group-by-interest aggregation.
userSchema.index({ interests: 1 });

module.exports = mongoose.model("User", userSchema);
