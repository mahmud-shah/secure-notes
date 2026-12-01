const request = require("supertest");
const Post = require("../src/models/Post");
const User = require("../src/models/User");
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

describe("GET /api/users/by-interest", () => {
  async function seedPeople() {
    const admin = await createUser({
      role: "admin",
      name: "Admin",
      interests: [],
    });
    await createUser({ name: "Mehjabin", interests: ["chess", "reading"] });
    await createUser({ name: "Imran", interests: ["chess"] });
    await createUser({ name: "Leila", interests: ["reading", "hiking"] });
    await createUser({ name: "Kenji", interests: ["cycling"] });
    return admin;
  }

  it("groups users by interest, sorted by name", async () => {
    const admin = await seedPeople();
    const res = await request(app)
      .get("/api/users/by-interest")
      .set(bearer(admin.token))
      .expect(200);

    expect(res.body.meta).toEqual({
      page: 1,
      limit: 10,
      total: 4,
      totalPages: 1,
    });
    const summary = res.body.data.map((g) => [
      g.interest,
      g.count,
      g.users.map((u) => u.name),
    ]);
    expect(summary).toEqual([
      ["chess", 2, ["Imran", "Mehjabin"]],
      ["cycling", 1, ["Kenji"]],
      ["hiking", 1, ["Leila"]],
      ["reading", 2, ["Leila", "Mehjabin"]],
    ]);
  });

  it("filters to one interest", async () => {
    const admin = await seedPeople();
    const res = await request(app)
      .get("/api/users/by-interest?interest=Reading")
      .set(bearer(admin.token))
      .expect(200);

    expect(res.body.meta.total).toBe(1);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ interest: "reading", count: 2 });
  });

  it("paginates groups and reports the total from the same call", async () => {
    const admin = await seedPeople();
    const res = await request(app)
      .get("/api/users/by-interest?page=2&limit=3")
      .set(bearer(admin.token))
      .expect(200);

    expect(res.body.meta).toEqual({
      page: 2,
      limit: 3,
      total: 4,
      totalPages: 2,
    });
    expect(res.body.data.map((g) => g.interest)).toEqual(["reading"]);
  });

  it("returns an empty page when nobody has the interest", async () => {
    const admin = await seedPeople();
    const res = await request(app)
      .get("/api/users/by-interest?interest=sailing")
      .set(bearer(admin.token))
      .expect(200);
    expect(res.body).toEqual({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  it("caps the users listed per group but keeps the real count", async () => {
    const admin = await createUser({ role: "admin" });
    for (let i = 0; i < 55; i += 1) {
      await createUser({
        name: `Reader ${String(i).padStart(2, "0")}`,
        interests: ["reading"],
      });
    }
    const res = await request(app)
      .get("/api/users/by-interest")
      .set(bearer(admin.token))
      .expect(200);
    expect(res.body.data[0].count).toBe(55);
    expect(res.body.data[0].users).toHaveLength(50);
  });

  it("runs as a single aggregate call", async () => {
    const admin = await seedPeople();
    const aggregate = jest.spyOn(User, "aggregate");
    const find = jest.spyOn(User, "find");
    const count = jest.spyOn(User, "countDocuments");

    await request(app)
      .get("/api/users/by-interest")
      .set(bearer(admin.token))
      .expect(200);

    expect(aggregate).toHaveBeenCalledTimes(1);
    expect(find).not.toHaveBeenCalled();
    expect(count).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});

describe("GET /api/users/:id/posts", () => {
  async function writePosts(authorId, count) {
    for (let i = 1; i <= count; i += 1) {
      await Post.create({
        author: authorId,
        title: `Post ${i}`,
        body: `Body ${i}`,
      });
    }
  }

  it("returns the user and their posts newest first", async () => {
    const reader = await createUser();
    const author = await createUser({ name: "Omar Haddad" });
    const other = await createUser();
    await writePosts(author.id, 3);
    await writePosts(other.id, 2);

    const res = await request(app)
      .get(`/api/users/${author.id}/posts`)
      .set(bearer(reader.token))
      .expect(200);

    expect(res.body.data.user).toEqual({ _id: author.id, name: "Omar Haddad" });
    expect(res.body.data.user.email).toBeUndefined();
    expect(res.body.data.posts.map((p) => p.title)).toEqual([
      "Post 3",
      "Post 2",
      "Post 1",
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, hasNextPage: false });
  });

  it("uses limit + 1 to work out hasNextPage", async () => {
    const author = await createUser();
    await writePosts(author.id, 5);

    const first = await request(app)
      .get(`/api/users/${author.id}/posts?limit=2`)
      .set(bearer(author.token))
      .expect(200);
    expect(first.body.data.posts.map((p) => p.title)).toEqual([
      "Post 5",
      "Post 4",
    ]);
    expect(first.body.meta.hasNextPage).toBe(true);

    const last = await request(app)
      .get(`/api/users/${author.id}/posts?limit=2&page=3`)
      .set(bearer(author.token))
      .expect(200);
    expect(last.body.data.posts.map((p) => p.title)).toEqual(["Post 1"]);
    expect(last.body.meta.hasNextPage).toBe(false);
  });

  it("returns an empty list for a user with no posts", async () => {
    const author = await createUser();
    const res = await request(app)
      .get(`/api/users/${author.id}/posts`)
      .set(bearer(author.token))
      .expect(200);
    expect(res.body.data.posts).toEqual([]);
  });

  it("returns 404 for an unknown user and 400 for a bad id", async () => {
    const { token } = await createUser();
    await request(app)
      .get("/api/users/64b7f0c2a1b2c3d4e5f60718/posts")
      .set(bearer(token))
      .expect(404);
    await request(app)
      .get("/api/users/nope/posts")
      .set(bearer(token))
      .expect(400);
  });
});

describe("posts", () => {
  it("lets the author or an admin delete a post, nobody else", async () => {
    const author = await createUser();
    const stranger = await createUser();
    const admin = await createUser({ role: "admin" });

    const created = await request(app)
      .post("/api/posts")
      .set(bearer(author.token))
      .send({
        title: "Srimangal weekend",
        body: "Rent a bicycle and go early.",
      })
      .expect(201);
    expect(created.body.data.author).toBe(author.id);

    const second = await Post.create({
      author: author.id,
      title: "Second",
      body: "Text",
    });

    await request(app)
      .delete(`/api/posts/${created.body.data._id}`)
      .set(bearer(stranger.token))
      .expect(403);
    await request(app)
      .delete(`/api/posts/${created.body.data._id}`)
      .set(bearer(author.token))
      .expect(204);
    await request(app)
      .delete(`/api/posts/${second._id}`)
      .set(bearer(admin.token))
      .expect(204);
    expect(await Post.countDocuments()).toBe(0);
  });
});
