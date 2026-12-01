const request = require("supertest");
const Note = require("../src/models/Note");
const {
  app,
  connect,
  disconnect,
  clearData,
  createUser,
  bearer,
} = require("./helpers");

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearData);

async function addNotes(ownerId, count) {
  const notes = Array.from({ length: count }, (_, i) => ({
    owner: ownerId,
    title: `Note ${i + 1}`,
    content: `Body ${i + 1}`,
  }));
  // Inserted one by one so their _ids are in creation order.
  for (const note of notes) await Note.create(note);
}

describe("notes CRUD", () => {
  it("creates, reads, updates and deletes a note", async () => {
    const { token } = await createUser();

    const created = await request(app)
      .post("/api/notes")
      .set(bearer(token))
      .send({ title: "Groceries", content: "Rice, lentils, onions" })
      .expect(201);
    const id = created.body.data._id;

    const read = await request(app)
      .get(`/api/notes/${id}`)
      .set(bearer(token))
      .expect(200);
    expect(read.body.data).toMatchObject({
      title: "Groceries",
      content: "Rice, lentils, onions",
    });

    const updated = await request(app)
      .patch(`/api/notes/${id}`)
      .set(bearer(token))
      .send({ title: "Groceries for Friday" })
      .expect(200);
    expect(updated.body.data.title).toBe("Groceries for Friday");
    expect(updated.body.data.content).toBe("Rice, lentils, onions");

    await request(app)
      .delete(`/api/notes/${id}`)
      .set(bearer(token))
      .expect(204);
    await request(app).get(`/api/notes/${id}`).set(bearer(token)).expect(404);
  });

  it("rejects unknown fields and empty updates", async () => {
    const { id: ownerId, token } = await createUser();
    await request(app)
      .post("/api/notes")
      .set(bearer(token))
      .send({ title: "Hi", owner: ownerId })
      .expect(400);

    const note = await Note.create({ owner: ownerId, title: "Hi" });
    await request(app)
      .patch(`/api/notes/${note._id}`)
      .set(bearer(token))
      .send({})
      .expect(400);
  });

  it("returns 400 for a malformed id", async () => {
    const { token } = await createUser();
    await request(app)
      .get("/api/notes/not-an-id")
      .set(bearer(token))
      .expect(400);
  });
});

describe("note ownership", () => {
  it("hides another user's note behind a 404", async () => {
    const alice = await createUser();
    const bob = await createUser();
    const note = await Note.create({ owner: alice.id, title: "Private plans" });

    await request(app)
      .get(`/api/notes/${note._id}`)
      .set(bearer(bob.token))
      .expect(404);
    await request(app)
      .patch(`/api/notes/${note._id}`)
      .set(bearer(bob.token))
      .send({ title: "Mine now" })
      .expect(404);
    await request(app)
      .delete(`/api/notes/${note._id}`)
      .set(bearer(bob.token))
      .expect(404);

    expect((await Note.findById(note._id)).title).toBe("Private plans");
  });

  it("only lists your own notes", async () => {
    const alice = await createUser();
    const bob = await createUser();
    await addNotes(alice.id, 2);
    await addNotes(bob.id, 3);

    const res = await request(app)
      .get("/api/notes")
      .set(bearer(alice.token))
      .expect(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((n) => n.owner === alice.id)).toBe(true);
  });

  it("lets an admin read but not change someone else’s note", async () => {
    const owner = await createUser();
    const admin = await createUser({ role: "admin" });
    const note = await Note.create({ owner: owner.id, title: "Shopping list" });

    await request(app)
      .get(`/api/notes/${note._id}`)
      .set(bearer(admin.token))
      .expect(200);
    await request(app)
      .patch(`/api/notes/${note._id}`)
      .set(bearer(admin.token))
      .send({ title: "Edited by admin" })
      .expect(404);
    await request(app)
      .delete(`/api/notes/${note._id}`)
      .set(bearer(admin.token))
      .expect(404);
  });
});

describe("pagination", () => {
  it("pages newest first with meta", async () => {
    const { id, token } = await createUser();
    await addNotes(id, 25);

    const res = await request(app)
      .get("/api/notes?page=2&limit=10")
      .set(bearer(token))
      .expect(200);

    expect(res.body.meta).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
    expect(res.body.data.map((n) => n.title)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Note ${15 - i}`),
    );
  });

  it("defaults to 10 and caps the limit at 50", async () => {
    const { id, token } = await createUser();
    await addNotes(id, 55);

    const defaults = await request(app)
      .get("/api/notes")
      .set(bearer(token))
      .expect(200);
    expect(defaults.body.meta).toMatchObject({ page: 1, limit: 10 });
    expect(defaults.body.data).toHaveLength(10);

    const capped = await request(app)
      .get("/api/notes?limit=500")
      .set(bearer(token))
      .expect(200);
    expect(capped.body.meta.limit).toBe(50);
    expect(capped.body.data).toHaveLength(50);
  });

  it("rejects bad page values and unknown query keys", async () => {
    const { token } = await createUser();
    await request(app).get("/api/notes?page=0").set(bearer(token)).expect(400);
    await request(app)
      .get("/api/notes?page=abc")
      .set(bearer(token))
      .expect(400);
    await request(app)
      .get("/api/notes?sort=title")
      .set(bearer(token))
      .expect(400);
  });
});

describe("admin notes view", () => {
  it("lists everyone’s notes and filters by owner", async () => {
    const admin = await createUser({ role: "admin" });
    const alice = await createUser({ name: "Alice Rahman" });
    const bob = await createUser();
    await addNotes(alice.id, 3);
    await addNotes(bob.id, 2);

    const all = await request(app)
      .get("/api/admin/notes")
      .set(bearer(admin.token))
      .expect(200);
    expect(all.body.meta.total).toBe(5);

    const filtered = await request(app)
      .get(`/api/admin/notes?owner=${alice.id}`)
      .set(bearer(admin.token))
      .expect(200);
    expect(filtered.body.meta.total).toBe(3);
    expect(filtered.body.data[0].owner).toMatchObject({
      _id: alice.id,
      name: "Alice Rahman",
    });
  });

  it("is closed to regular users", async () => {
    const { token } = await createUser();
    await request(app).get("/api/admin/notes").set(bearer(token)).expect(403);
  });
});
