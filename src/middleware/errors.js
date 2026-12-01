const logger = require("../config/logger");
const HttpError = require("../utils/httpError");

function notFound(req, res) {
  res
    .status(404)
    .json({ error: { message: `No route for ${req.method} ${req.path}` } });
}

// Express only treats a middleware as an error handler when it takes four arguments.
function errorHandler(err, req, res, next) {
  let status = 500;
  let message = "Something went wrong on our side";
  let details;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err.code === 11000 && err.keyPattern?.email) {
    status = 409;
    message = "That email is already registered";
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Request body is not valid JSON";
  } else if (err.type === "entity.too.large") {
    status = 413;
    message = "Request body is too large";
  } else if (err.name === "ValidationError") {
    status = 400;
    message = "Some fields are invalid";
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  if (status >= 500) {
    logger.error({ err }, "Unhandled error");
  }

  const body = { error: { message } };
  if (details) body.error.details = details;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
