const userService = require("../services/userService");
const postService = require("../services/postService");

async function getMe(req, res) {
  res.json({ data: await userService.getUser(req.user.id) });
}

async function updateMe(req, res) {
  res.json({
    data: await userService.updateProfile(req.user.id, req.valid.body),
  });
}

async function removeMe(req, res) {
  await userService.deleteOwnAccount(req.user.id, req.valid.body.password);
  res.status(204).end();
}

async function list(req, res) {
  const { users, meta } = await userService.listUsers(req.valid.query);
  res.json({ data: users, meta });
}

async function create(req, res) {
  res.status(201).json({ data: await userService.createUser(req.valid.body) });
}

async function getOne(req, res) {
  res.json({ data: await userService.getUser(req.valid.params.id) });
}

async function update(req, res) {
  res.json({
    data: await userService.updateUser(req.valid.params.id, req.valid.body),
  });
}

async function remove(req, res) {
  await userService.deleteUser(req.valid.params.id, req.user.id);
  res.status(204).end();
}

async function byInterest(req, res) {
  const { groups, meta } = await userService.groupByInterest(req.valid.query);
  res.json({ data: groups, meta });
}

async function posts(req, res) {
  const { user, posts, meta } = await postService.listUserPosts(
    req.valid.params.id,
    req.valid.query,
  );
  res.json({ data: { user, posts }, meta });
}

module.exports = {
  getMe,
  updateMe,
  removeMe,
  list,
  create,
  getOne,
  update,
  remove,
  byInterest,
  posts,
};
