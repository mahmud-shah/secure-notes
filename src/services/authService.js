const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const HttpError = require("../utils/httpError");

// Cost 12 in real use; the test suite drops it so hundreds of hashes don't take minutes.
const SALT_ROUNDS = env.NODE_ENV === "test" ? 4 : 12;

// Compared against when the email doesn't exist, so a miss costs about as much
// time as a wrong password and response timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

const INVALID_LOGIN = "Email or password is incorrect";

function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

function passwordMatches(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

function signToken(userId) {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: String(userId),
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: "HS256",
  });
}

// Pinning the algorithm stops a token signed with "none" or another alg from being accepted.
function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }).sub;
}

async function register({ name, email, password }) {
  const passwordHash = await hashPassword(password);
  const user = await User.create({ name, email, passwordHash, role: "user" });
  return { token: signToken(user._id), user: publicUser(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+passwordHash").lean();
  const matches = await bcrypt.compare(
    password,
    user ? user.passwordHash : DUMMY_HASH,
  );

  if (!user || !matches) {
    throw new HttpError(401, INVALID_LOGIN);
  }

  return { token: signToken(user._id), user: publicUser(user) };
}

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    interests: user.interests,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

module.exports = {
  hashPassword,
  passwordMatches,
  signToken,
  verifyToken,
  register,
  login,
  publicUser,
};
