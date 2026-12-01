const User = require("../models/User");
const { verifyToken } = require("../services/authService");
const { objectId } = require("../utils/schemas");
const HttpError = require("../utils/httpError");

// The user is reloaded on every request instead of trusting a role in the token,
// so deleting or demoting someone takes effect immediately.
async function authenticate(req, res, next) {
  const [scheme, token] = (req.get("authorization") || "").split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new HttpError(401, "Sign in to continue");
  }

  let userId;
  try {
    userId = verifyToken(token);
  } catch {
    throw new HttpError(401, "Your session is invalid or has expired");
  }

  if (!objectId.safeParse(userId).success) {
    throw new HttpError(401, "Your session is invalid or has expired");
  }

  const user = await User.findById(userId, "name email role").lean();
  if (!user) {
    throw new HttpError(401, "Your account no longer exists");
  }

  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
  next();
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, "You don't have access to this");
    }
    next();
  };
}

module.exports = { authenticate, authorize };
