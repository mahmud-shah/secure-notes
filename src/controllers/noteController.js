const noteService = require("../services/noteService");

async function listMine(req, res) {
  const { notes, meta } = await noteService.listOwnNotes(
    req.user.id,
    req.valid.query,
  );
  res.json({ data: notes, meta });
}

async function listAll(req, res) {
  const { notes, meta } = await noteService.listAllNotes(req.valid.query);
  res.json({ data: notes, meta });
}

async function getOne(req, res) {
  res.json({ data: await noteService.getNote(req.valid.params.id, req.user) });
}

async function create(req, res) {
  res
    .status(201)
    .json({ data: await noteService.createNote(req.user.id, req.valid.body) });
}

async function update(req, res) {
  const note = await noteService.updateNote(
    req.valid.params.id,
    req.user.id,
    req.valid.body,
  );
  res.json({ data: note });
}

async function remove(req, res) {
  await noteService.deleteNote(req.valid.params.id, req.user.id);
  res.status(204).end();
}

module.exports = { listMine, listAll, getOne, create, update, remove };
