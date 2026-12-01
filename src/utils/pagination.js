function pageMeta(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

function skipFor(page, limit) {
  return (page - 1) * limit;
}

module.exports = { pageMeta, skipFor };
