const mongoose = require("mongoose");

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, maxlength: 10000 },
  },
  { timestamps: true, versionKey: false },
);

// The $lookup join on author plus its newest-first sort and paging, and cascade delete.
postSchema.index({ author: 1, _id: -1 });

module.exports = mongoose.model("Post", postSchema);
