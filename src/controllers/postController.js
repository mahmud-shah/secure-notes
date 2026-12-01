const postService = require("../services/postService");

async function create(req, res) {
  res
    .status(201)
    .json({ data: await postService.createPost(req.user.id, req.valid.body) });
}

async function remove(req, res) {
  await postService.deletePost(req.valid.params.id, req.user);
  res.status(204).end();
}

module.exports = { create, remove };
