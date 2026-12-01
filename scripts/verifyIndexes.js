const mongoose = require("mongoose");
const env = require("../src/config/env");
const User = require("../src/models/User");
const Note = require("../src/models/Note");
const Post = require("../src/models/Post");
const { interestGroupsPipeline } = require("../src/services/userService");
const { userPostsPipeline } = require("../src/services/postService");
const { buildSampleData } = require("./sampleData");

const EXPECTED_INDEXES = {
  users: ["_id_", "email_1", "interests_1"],
  notes: ["_id_", "owner_1__id_-1"],
  posts: ["_id_", "author_1__id_-1"],
};

const LIST_FIELDS = "owner title content createdAt updatedAt";
const page = { page: 2, limit: 10 };

// Mongo names indexes field_direction joined by "_", except the default one.
function indexNameFor(keyPattern) {
  const name = Object.entries(keyPattern)
    .map(([field, direction]) => `${field}_${direction}`)
    .join("_");
  return name === "_id_1" ? "_id_" : name;
}

// Walks an explain document and collects what the winning plan did. Rejected
// plans are skipped so a COLLSCAN the planner threw away doesn't count.
function summarize(explain) {
  const stages = [];
  const indexes = new Set();
  let docsExamined = 0;
  let keysExamined = 0;

  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;

    if (typeof node.stage === "string" && !stages.includes(node.stage))
      stages.push(node.stage);
    if (node.indexName) indexes.add(node.indexName);
    else if (node.keyPattern && typeof node.keyPattern === "object") {
      indexes.add(indexNameFor(node.keyPattern));
    }
    if (node.stage === "IDHACK") indexes.add("_id_");

    // $lookup reports its inner work as counters instead of plan stages.
    if (Array.isArray(node.indexesUsed))
      node.indexesUsed.forEach((name) => indexes.add(name));
    if (node.collectionScans > 0 && !stages.includes("COLLSCAN"))
      stages.push("COLLSCAN");

    if (typeof node.totalDocsExamined === "number")
      docsExamined += node.totalDocsExamined;
    if (typeof node.totalKeysExamined === "number")
      keysExamined += node.totalKeysExamined;

    for (const [key, value] of Object.entries(node)) {
      if (key !== "rejectedPlans" && key !== "allPlansExecution") walk(value);
    }
  })(explain);

  return { stages, indexes: [...indexes], docsExamined, keysExamined };
}

function explainDelete(collection, filter) {
  return mongoose.connection.db.command({
    explain: { delete: collection, deletes: [{ q: filter, limit: 0 }] },
    verbosity: "executionStats",
  });
}

async function seed() {
  const data = buildSampleData();
  await User.insertMany(data.users, { lean: true });
  await Note.insertMany(data.notes, { lean: true });
  await Post.insertMany(data.posts, { lean: true });
  return data;
}

function buildChecks({ users, busyUser }) {
  const someUser = users[25];
  const ownerId = busyUser._id;

  return [
    {
      name: "login: user by email",
      needs: ["email_1"],
      run: () =>
        User.findOne({ email: someUser.email }).explain("executionStats"),
    },
    {
      name: "profile / admin read: user by _id",
      needs: ["_id_"],
      run: () =>
        User.findById(someUser._id, "name email role").explain(
          "executionStats",
        ),
    },
    {
      name: "admin: list users newest first",
      needs: ["_id_"],
      run: () =>
        User.find({}, "name email role")
          .sort({ _id: -1 })
          .skip(10)
          .limit(10)
          .explain("executionStats"),
    },
    {
      name: "my notes: page newest first",
      needs: ["owner_1__id_-1"],
      run: () =>
        Note.find({ owner: ownerId }, LIST_FIELDS)
          .sort({ _id: -1 })
          .skip(10)
          .limit(10)
          .explain("executionStats"),
    },
    {
      name: "my notes / admin ?owner=: count",
      needs: ["owner_1__id_-1"],
      run: () =>
        Note.collection
          .aggregate([
            { $match: { owner: ownerId } },
            { $group: { _id: 1, n: { $sum: 1 } } },
          ])
          .explain("executionStats"),
    },
    {
      name: "admin: all notes newest first",
      needs: ["_id_"],
      run: () =>
        Note.find({}, LIST_FIELDS)
          .sort({ _id: -1 })
          .skip(10)
          .limit(10)
          .explain("executionStats"),
    },
    {
      name: "admin: notes ?owner= newest first",
      needs: ["owner_1__id_-1"],
      run: () =>
        Note.find({ owner: ownerId }, LIST_FIELDS)
          .sort({ _id: -1 })
          .limit(10)
          .explain("executionStats"),
    },
    {
      name: "admin: note owners (populate)",
      needs: ["_id_"],
      run: () =>
        User.find(
          { _id: { $in: users.slice(0, 10).map((u) => u._id) } },
          "name email",
        ).explain("executionStats"),
    },
    {
      // Either index answers this; the planner usually picks _id.
      name: "single note: _id + owner",
      needs: [["_id_", "owner_1__id_-1"]],
      run: async () => {
        const note = await Note.findOne({ owner: ownerId }, "_id").lean();
        return Note.findOne({ _id: note._id, owner: ownerId }).explain(
          "executionStats",
        );
      },
    },
    {
      name: "single note: _id (admin)",
      needs: ["_id_"],
      run: async () => {
        const note = await Note.findOne({}, "_id").lean();
        return Note.findById(note._id).explain("executionStats");
      },
    },
    {
      name: "single post: _id (delete check)",
      needs: ["_id_"],
      run: async () => {
        const post = await Post.findOne({}, "_id").lean();
        return Post.findById(post._id, "author").explain("executionStats");
      },
    },
    {
      name: "scenario 1: groups, ?interest=chess",
      needs: ["interests_1"],
      run: () =>
        User.aggregate(
          interestGroupsPipeline({ interest: "chess", ...page }),
        ).explain("executionStats"),
    },
    {
      // Grouping every user means reading every user, so no index can help here.
      name: "scenario 1: groups, all interests",
      fullScanExpected: true,
      run: () =>
        User.aggregate(interestGroupsPipeline(page)).explain("executionStats"),
    },
    {
      name: "scenario 2: user posts via $lookup",
      needs: ["_id_", "author_1__id_-1"],
      run: () =>
        User.aggregate(userPostsPipeline(String(ownerId), page)).explain(
          "executionStats",
        ),
    },
    {
      name: "cascade: delete notes by owner",
      needs: ["owner_1__id_-1"],
      run: () => explainDelete("notes", { owner: ownerId }),
    },
    {
      name: "cascade: delete posts by author",
      needs: ["author_1__id_-1"],
      run: () => explainDelete("posts", { author: ownerId }),
    },
  ];
}

function judge(check, summary) {
  const scanned = summary.stages.includes("COLLSCAN");
  if (check.fullScanExpected)
    return scanned ? "ok (full scan by design)" : "ok";
  if (scanned) return "FAIL: COLLSCAN";

  const missing = check.needs.filter((need) => {
    const options = Array.isArray(need) ? need : [need];
    return !options.some((name) => summary.indexes.includes(name));
  });
  return missing.length ? `FAIL: no ${missing.flat().join(" / ")}` : "ok";
}

async function checkIndexList() {
  const problems = [];
  console.log("\nIndexes per collection");
  for (const model of [User, Note, Post]) {
    const collection = model.collection.name;
    const indexes = await model.listIndexes();
    const names = indexes.map((index) => index.name).sort();
    for (const index of indexes) {
      const unique = index.unique ? " unique" : "";
      console.log(
        `  ${collection.padEnd(6)} ${index.name.padEnd(18)} ${JSON.stringify(index.key)}${unique}`,
      );
    }
    const expected = [...EXPECTED_INDEXES[collection]].sort();
    if (names.join() !== expected.join()) {
      problems.push(
        `${collection} has [${names.join(", ")}], expected [${expected.join(", ")}]`,
      );
    }
  }
  return problems;
}

async function main() {
  const dbName = `secure_notes_index_check_${Date.now()}`;
  await mongoose.connect(env.MONGO_URI, { dbName, autoIndex: false });
  console.log(`Using throwaway database ${dbName}`);

  try {
    await mongoose.syncIndexes();
    const data = await seed();
    console.log(
      `Seeded ${data.users.length} users, ${data.notes.length} notes, ${data.posts.length} posts\n`,
    );

    const rows = [];
    for (const check of buildChecks(data)) {
      const summary = summarize(await check.run());
      rows.push({
        query: check.name,
        plan: summary.stages.join(" > "),
        index: summary.indexes.join(", ") || "-",
        docsExamined: summary.docsExamined,
        keysExamined: summary.keysExamined,
        result: judge(check, summary),
      });
    }
    console.table(rows);

    const failures = rows.filter((row) => row.result.startsWith("FAIL"));
    const indexProblems = await checkIndexList();

    for (const problem of indexProblems) console.log(`  FAIL: ${problem}`);
    if (failures.length || indexProblems.length) {
      console.log(
        `\n${failures.length + indexProblems.length} problem(s) found`,
      );
      process.exitCode = 1;
    } else {
      console.log(
        "\nEvery indexed path uses its index and there are no extra indexes.",
      );
    }
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
