const HttpError = require("../utils/httpError");

// Express 5 makes req.query read-only, so parsed values live on req.valid.
// Strict schemas reject unknown keys and anything that isn't the expected type,
// which is what keeps objects like { "$ne": "" } out of Mongo queries.
function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    const details = [];

    for (const source of ["params", "query", "body"]) {
      if (!schemas[source]) continue;

      const result = schemas[source].safeParse(req[source] ?? {});
      if (result.success) {
        req.valid[source] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({
            field: [source, ...issue.path].join("."),
            message: issue.message,
          });
        }
      }
    }

    if (details.length) {
      throw new HttpError(400, "Some fields are invalid", details);
    }
    next();
  };
}

module.exports = validate;
