const mongoose = require("mongoose");
const Post = require("../models/Post");
const User = require("../models/User");
const HttpError = require("../utils/httpError");
const { skipFor } = require("../utils/pagination");

async function createPost(authorId, fields) {
  const post = await Post.create({ ...fields, author: authorId });
  const { _id, author, title, body, createdAt, updatedAt } = post;
  return { _id, author, title, body, createdAt, updatedAt };
}

async function deletePost(id, user) {
  const post = await Post.findById(id, "author").lean();
  if (!post) throw new HttpError(404, "Post not found");

  if (String(post.author) !== user.id && user.role !== "admin") {
    throw new HttpError(403, "You can only delete your own posts");
  }
  await Post.deleteOne({ _id: id });
}

function userPostsPipeline(userId, { page, limit }) {
  // The $lookup equality on author followed by the _id sort maps onto the
  // { author: 1, _id: -1 } index, so the join reads posts already in order and
  // stops after limit + 1. The extra post tells us whether there's a next page
  // without running a separate count.
  return [
    { $match: { _id: new mongoose.Types.ObjectId(userId) } },
    {
      $lookup: {
        from: Post.collection.name,
        localField: "_id",
        foreignField: "author",
        pipeline: [
          { $sort: { _id: -1 } },
          { $skip: skipFor(page, limit) },
          { $limit: limit + 1 },
          { $project: { title: 1, body: 1, createdAt: 1, updatedAt: 1 } },
        ],
        as: "posts",
      },
    },
    { $project: { name: 1, posts: 1 } },
  ];
}

async function listUserPosts(userId, { page, limit }) {
  const [user] = await User.aggregate(
    userPostsPipeline(userId, { page, limit }),
  );
  if (!user) throw new HttpError(404, "User not found");

  return {
    user: { _id: user._id, name: user.name },
    posts: user.posts.slice(0, limit),
    meta: { page, limit, hasNextPage: user.posts.length > limit },
  };
}

module.exports = { createPost, deletePost, listUserPosts, userPostsPipeline };
