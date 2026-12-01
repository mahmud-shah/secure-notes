const Note = require("../models/Note");
const HttpError = require("../utils/httpError");
const { pageMeta, skipFor } = require("../utils/pagination");

const NOTE_FIELDS = "owner title content createdAt updatedAt";

// Someone else's note gets the same 404 as a missing one, so note ids can't be probed.
const notFound = () => new HttpError(404, "Note not found");

function toNote(doc) {
  const { _id, owner, title, content, createdAt, updatedAt } = doc;
  return { _id, owner, title, content, createdAt, updatedAt };
}

async function listOwnNotes(ownerId, { page, limit }) {
  const filter = { owner: ownerId };
  const [notes, total] = await Promise.all([
    Note.find(filter, NOTE_FIELDS)
      .sort({ _id: -1 })
      .skip(skipFor(page, limit))
      .limit(limit)
      .lean(),
    Note.countDocuments(filter),
  ]);
  return { notes, meta: pageMeta(page, limit, total) };
}

async function listAllNotes({ owner, page, limit }) {
  const filter = owner ? { owner } : {};
  const [notes, total] = await Promise.all([
    Note.find(filter, NOTE_FIELDS)
      .sort({ _id: -1 })
      .skip(skipFor(page, limit))
      .limit(limit)
      .populate("owner", "name email")
      .lean(),
    owner ? Note.countDocuments(filter) : Note.estimatedDocumentCount(),
  ]);
  return { notes, meta: pageMeta(page, limit, total) };
}

// Admins can read any note but only change their own.
async function getNote(id, user) {
  const filter =
    user.role === "admin" ? { _id: id } : { _id: id, owner: user.id };
  const note = await Note.findOne(filter, NOTE_FIELDS).lean();
  if (!note) throw notFound();
  return note;
}

async function createNote(ownerId, fields) {
  const note = await Note.create({ ...fields, owner: ownerId });
  return toNote(note);
}

async function updateNote(id, ownerId, changes) {
  const note = await Note.findOneAndUpdate(
    { _id: id, owner: ownerId },
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  )
    .select(NOTE_FIELDS)
    .lean();
  if (!note) throw notFound();
  return note;
}

async function deleteNote(id, ownerId) {
  const { deletedCount } = await Note.deleteOne({ _id: id, owner: ownerId });
  if (!deletedCount) throw notFound();
}

module.exports = {
  listOwnNotes,
  listAllNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
};
