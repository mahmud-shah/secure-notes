const os = require("node:os");
const mongoose = require("mongoose");
const createApp = require("../src/app");
const User = require("../src/models/User");
const Note = require("../src/models/Note");
const Post = require("../src/models/Post");
const { hashPassword, signToken } = require("../src/services/authService");

const app = createApp();

async function connect() {
  // A database per test file keeps files independent of each other.
  const dbName = `test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  // Fail in a few seconds with the real reason (e.g. ECONNREFUSED) instead of
  // hanging until Jest's hook timeout hides it.
  await mongoose.connect(process.env.MONGO_URI, {
    dbName,
    serverSelectionTimeoutMS: 4000,
    // The driver loads `os` with a dynamic import(), which Jest's sandbox rejects
    // unless Node runs with --experimental-vm-modules. Without it the driver sends
    // an empty handshake and the server refuses the connection, so hand it `os`.
    runtimeAdapters: { os },
  });
  await mongoose.syncIndexes();
}

async function disconnect() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

async function clearData() {
  await Promise.all([
    User.deleteMany({}),
    Note.deleteMany({}),
    Post.deleteMany({}),
  ]);
}

let counter = 0;

async function createUser({
  role = "user",
  interests = [],
  name,
  password = "correct horse",
} = {}) {
  counter += 1;
  const user = await User.create({
    name: name || `Test Person ${counter}`,
    email: `person${counter}@example.com`,
    passwordHash: await hashPassword(password),
    role,
    interests,
  });
  return { user, id: String(user._id), token: signToken(user._id), password };
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, connect, disconnect, clearData, createUser, bearer };
