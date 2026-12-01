const request = require("supertest");
const User = require("../src/models/User");
const Note = require("../src/models/Note");
const Post = require("../src/models/Post");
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

describe("own profile", () => {
  it("returns the profile without the password hash", async () => {
    const { token } = await createUser({ name: "Farhana Akter" });
    const res = await request(app)
      .get("/api/users/me")
      .set(bearer(token))
      .expect(200);
    expect(res.body.data).toMatchObject({
      name: "Farhana Akter",
      role: "user",
    });
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it("updates name and interests, normalising interests", async () => {
    const { token } = await createUser();
    const res = await request(app)
      .patch("/api/users/me")
      .set(bearer(token))
      .send({ name: "Rakib Islam", interests: [" Chess", "chess", "READING "] })
      .expect(200);
    expect(res.body.data).toMatchObject({
      name: "Rakib Islam",
      interests: ["chess", "reading"],
    });
  });

  it("cannot change role or email", async () => {
    const { token } = await createUser();
    await request(app)
      .patch("/api/users/me")
      .set(bearer(token))
      .send({ role: "admin" })
      .expect(400);
    await request(app)
      .patch("/api/users/me")
      .set(bearer(token))
      .send({ email: "new@example.com" })
      .expect(400);
  });
});

describe("role enforcement", () => {
  it("blocks regular users from admin routes", async () => {
    const { token } = await createUser();
    const other = await createUser();

    await request(app).get("/api/users").set(bearer(token)).expect(403);
    await request(app)
      .get(`/api/users/${other.id}`)
      .set(bearer(token))
      .expect(403);
    await request(app)
      .post("/api/users")
      .set(bearer(token))
      .send({ name: "X", email: "x@example.com", password: "longenough" })
      .expect(403);
    await request(app)
      .patch(`/api/users/${other.id}`)
      .set(bearer(token))
      .send({ name: "X" })
      .expect(403);
    await request(app)
      .delete(`/api/users/${other.id}`)
      .set(bearer(token))
      .expect(403);
    await request(app)
      .get("/api/users/by-interest")
      .set(bearer(token))
      .expect(403);
  });
});

describe("admin user management", () => {
  it("lists users newest first with pagination meta", async () => {
    const admin = await createUser({ role: "admin" });
    for (let i = 0; i < 4; i += 1) await createUser();

    const res = await request(app)
      .get("/api/users?page=1&limit=3")
      .set(bearer(admin.token))
      .expect(200);

    expect(res.body.meta).toEqual({
      page: 1,
      limit: 3,
      total: 5,
      totalPages: 2,
    });
    const ids = res.body.data.map((u) => u._id);
    expect([...ids].sort().reverse()).toEqual(ids);
    expect(res.body.data.every((u) => u.passwordHash === undefined)).toBe(true);
  });

  it("creates a user who can then log in", async () => {
    const admin = await createUser({ role: "admin" });
    const res = await request(app)
      .post("/api/users")
      .set(bearer(admin.token))
      .send({
        name: "Tasnim Chowdhury",
        email: "tasnim@example.com",
        password: "tea-garden-7",
        role: "admin",
        interests: ["Hiking"],
      })
      .expect(201);
    expect(res.body.data).toMatchObject({
      role: "admin",
      interests: ["hiking"],
    });
    expect(res.body.data.passwordHash).toBeUndefined();

    await request(app)
      .post("/api/auth/login")
      .send({ email: "tasnim@example.com", password: "tea-garden-7" })
      .expect(200);
  });

  it("reads and updates a user, including a password reset", async () => {
    const admin = await createUser({ role: "admin" });
    const target = await createUser();

    await request(app)
      .get(`/api/users/${target.id}`)
      .set(bearer(admin.token))
      .expect(200);
    const res = await request(app)
      .patch(`/api/users/${target.id}`)
      .set(bearer(admin.token))
      .send({ name: "Renamed Person", password: "brand-new-password" })
      .expect(200);
    expect(res.body.data.name).toBe("Renamed Person");

    await request(app)
      .post("/api/auth/login")
      .send({ email: target.user.email, password: "brand-new-password" })
      .expect(200);
  });

  it("returns 404 for a user that does not exist", async () => {
    const admin = await createUser({ role: "admin" });
    await request(app)
      .get("/api/users/64b7f0c2a1b2c3d4e5f60718")
      .set(bearer(admin.token))
      .expect(404);
  });

  it("does not let an admin delete themselves", async () => {
    const admin = await createUser({ role: "admin" });
    await request(app)
      .delete(`/api/users/${admin.id}`)
      .set(bearer(admin.token))
      .expect(400);
  });

  it("does not let the last admin be demoted", async () => {
    const admin = await createUser({ role: "admin" });
    const res = await request(app)
      .patch(`/api/users/${admin.id}`)
      .set(bearer(admin.token))
      .send({ role: "user" })
      .expect(409);
    expect(res.body.error.message).toMatch(/last admin/);
    expect((await User.findById(admin.id)).role).toBe("admin");
  });

  it("allows demoting an admin when another admin remains", async () => {
    const admin = await createUser({ role: "admin" });
    const second = await createUser({ role: "admin" });
    await request(app)
      .patch(`/api/users/${second.id}`)
      .set(bearer(admin.token))
      .send({ role: "user" })
      .expect(200);
  });

  it("deletes a user together with their notes and posts", async () => {
    const admin = await createUser({ role: "admin" });
    const doomed = await createUser();
    const survivor = await createUser();

    await Note.create([
      { owner: doomed.id, title: "One" },
      { owner: doomed.id, title: "Two" },
      { owner: survivor.id, title: "Keep me" },
    ]);
    await Post.create([
      { author: doomed.id, title: "Gone", body: "Soon" },
      { author: survivor.id, title: "Stays", body: "Here" },
    ]);

    await request(app)
      .delete(`/api/users/${doomed.id}`)
      .set(bearer(admin.token))
      .expect(204);

    expect(await User.exists({ _id: doomed.id })).toBeNull();
    expect(await Note.countDocuments({ owner: doomed.id })).toBe(0);
    expect(await Post.countDocuments({ author: doomed.id })).toBe(0);
    expect(await Note.countDocuments({ owner: survivor.id })).toBe(1);
    expect(await Post.countDocuments({ author: survivor.id })).toBe(1);

    // The deleted user's token stops working straight away.
    await request(app).get("/api/notes").set(bearer(doomed.token)).expect(401);
  });
});

describe("deleting your own account", () => {
  it("removes the account, its notes and posts after checking the password", async () => {
    const me = await createUser();
    const other = await createUser();
    await Note.create({ owner: me.id, title: "Mine" });
    await Post.create({ author: me.id, title: "Hello", body: "World" });
    await Note.create({ owner: other.id, title: "Theirs" });

    await request(app)
      .delete("/api/users/me")
      .set(bearer(me.token))
      .send({ password: me.password })
      .expect(204);

    expect(await User.exists({ _id: me.id })).toBeNull();
    expect(await Note.countDocuments({ owner: me.id })).toBe(0);
    expect(await Post.countDocuments({ author: me.id })).toBe(0);
    expect(await Note.countDocuments({ owner: other.id })).toBe(1);
    await request(app).get("/api/users/me").set(bearer(me.token)).expect(401);
  });

  it("keeps the account when the password is wrong", async () => {
    const me = await createUser();
    const res = await request(app)
      .delete("/api/users/me")
      .set(bearer(me.token))
      .send({ password: "not my password" })
      .expect(400);

    expect(res.body.error.message).toMatch(/incorrect/);
    expect(await User.exists({ _id: me.id })).not.toBeNull();
  });

  it("requires the password field", async () => {
    const me = await createUser();
    await request(app)
      .delete("/api/users/me")
      .set(bearer(me.token))
      .send({})
      .expect(400);
  });

  it("does not let an admin delete their own account", async () => {
    const admin = await createUser({ role: "admin" });
    await createUser({ role: "admin" });
    await request(app)
      .delete("/api/users/me")
      .set(bearer(admin.token))
      .send({ password: admin.password })
      .expect(403);
    expect(await User.exists({ _id: admin.id })).not.toBeNull();
  });
});
