const authService = require("../services/authService");

async function register(req, res) {
  const data = await authService.register(req.valid.body);
  res.status(201).json({ data });
}

async function login(req, res) {
  const data = await authService.login(req.valid.body);
  res.json({ data });
}

module.exports = { register, login };
