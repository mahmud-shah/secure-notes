const User = require("../models/User");
const Note = require("../models/Note");
const Post = require("../models/Post");
const HttpError = require("../utils/httpError");
const { hashPassword, passwordMatches, publicUser } = require("./authService");
const { pageMeta, skipFor } = require("../utils/pagination");

const PUBLIC_FIELDS = "name email role interests createdAt updatedAt";

// A popular interest could hold thousands of users, and everything $facet
// returns has to fit in one 16MB document. A plain $push would collect every
// member, so $topN keeps a name-sorted sample per group instead; `count` stays exact.
const USERS_PER_GROUP = 50;

async function getUser(id) {
  const user = await User.findById(id, PUBLIC_FIELDS).lean();
  if (!user) throw new HttpError(404, "User not found");
  return user;
}

async function updateProfile(id, changes) {
  const user = await User.findByIdAndUpdate(
    id,
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  )
    .select(PUBLIC_FIELDS)
    .lean();
  if (!user) throw new HttpError(404, "User not found");
  return user;
}

async function listUsers({ page, limit }) {
  const [users, total] = await Promise.all([
    User.find({}, PUBLIC_FIELDS)
      .sort({ _id: -1 })
      .skip(skipFor(page, limit))
      .limit(limit)
      .lean(),
    // No filter here, so the count from collection metadata is enough and skips a full scan.
    User.estimatedDocumentCount(),
  ]);
  return { users, meta: pageMeta(page, limit, total) };
}

async function createUser({ password, ...fields }) {
  const passwordHash = await hashPassword(password);
  const user = await User.create({ ...fields, passwordHash });
  return publicUser(user);
}

async function updateUser(id, { password, ...changes }) {
  if (password) {
    changes.passwordHash = await hashPassword(password);
  }
  if (changes.role === "user") {
    await ensureNotLastAdmin(id);
  }
  return updateProfile(id, changes);
}

async function deleteUser(id, currentUserId) {
  if (id === currentUserId) {
    throw new HttpError(400, "You can't delete your own account");
  }
  await removeWithContent(id);
}

// Asking for the password again means a stolen token alone can't wipe an account.
// Admins are kept out of this path for the same reason they can't delete
// themselves from the users screen: it would be too easy to lose the last admin.
async function deleteOwnAccount(id, password) {
  const user = await User.findById(id).select("+passwordHash").lean();
  if (!user) throw new HttpError(404, "User not found");

  if (user.role === "admin") {
    throw new HttpError(
      403,
      "Admins can't delete their own account. Ask another admin to remove it.",
    );
  }
  if (!(await passwordMatches(password, user.passwordHash))) {
    throw new HttpError(400, "That password is incorrect");
  }

  await removeWithContent(id);
}

async function removeWithContent(id) {
  const { deletedCount } = await User.deleteOne({ _id: id });
  if (!deletedCount) throw new HttpError(404, "User not found");

  // Both deletes use the owner/author prefix of their compound index.
  await Promise.all([
    Note.deleteMany({ owner: id }),
    Post.deleteMany({ author: id }),
  ]);
}

// Only runs when someone is being demoted, which is rare enough that scanning
// users here costs less than keeping a role index on every write.
async function ensureNotLastAdmin(id) {
  const target = await User.findById(id, "role").lean();
  if (!target) throw new HttpError(404, "User not found");
  if (target.role !== "admin") return;

  const admins = await User.countDocuments({ role: "admin" });
  if (admins <= 1) {
    throw new HttpError(409, "Can't demote the last admin");
  }
}

// Built separately so scripts/verifyIndexes.js can explain the exact pipeline the API runs.
function interestGroupsPipeline({ interest, page, limit }) {
  // The first $match narrows documents through the multikey index. After
  // $unwind each user's other interests are still there, so the same match
  // runs again to keep only the requested group.
  const onlyInterest = interest ? [{ $match: { interests: interest } }] : [];

  return [
    ...onlyInterest,
    { $project: { name: 1, interests: 1 } },
    { $unwind: "$interests" },
    ...onlyInterest,
    {
      $group: {
        _id: "$interests",
        count: { $sum: 1 },
        users: {
          $topN: {
            n: USERS_PER_GROUP,
            sortBy: { name: 1 },
            output: { _id: "$_id", name: "$name" },
          },
        },
      },
    },
    { $sort: { _id: 1 } },
    // One round trip gives both the page and the total number of groups.
    {
      $facet: {
        groups: [
          { $skip: skipFor(page, limit) },
          { $limit: limit },
          { $project: { _id: 0, interest: "$_id", count: 1, users: 1 } },
        ],
        total: [{ $count: "count" }],
      },
    },
  ];
}

async function groupByInterest(options) {
  const [result] = await User.aggregate(interestGroupsPipeline(options));
  const total = result.total[0]?.count ?? 0;
  return {
    groups: result.groups,
    meta: pageMeta(options.page, options.limit, total),
  };
}

module.exports = {
  getUser,
  updateProfile,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  deleteOwnAccount,
  groupByInterest,
  interestGroupsPipeline,
};
