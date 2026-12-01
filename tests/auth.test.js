const request = require("supertest");
const jwt = require("jsonwebtoken");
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

describe("register", () => {
  it("creates a plain user and returns a token", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Nusrat Jahan",
      email: "  Nusrat@Example.com ",
      password: "monsoon-2024",
    });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({
      email: "nusrat@example.com",
      role: "user",
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it("rejects a role in the body", async () => {
    const res = await request(app).post("/api/auth/register").send({
      name: "Sneaky",
      email: "sneaky@example.com",
      password: "longenough",
      role: "admin",
    });

    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it("rejects a duplicate email", async () => {
    const body = {
      name: "Arif Hossain",
      email: "arif@example.com",
      password: "longenough",
    };
    await request(app).post("/api/auth/register").send(body).expect(201);

    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...body, email: "ARIF@example.com" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already registered/);
  });

  it("returns field details for invalid input", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "", email: "not-an-email", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(["body.name", "body.email", "body.password"]),
    );
  });
});

describe("login", () => {
  it("returns a token for the right password", async () => {
    const { user, password } = await createUser();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password });

    expect(res.status).toBe(200);
    expect(jwt.decode(res.body.data.token).sub).toBe(String(user._id));
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const { user } = await createUser();
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password: "nope-nope" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "nope-nope" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it("rejects operator injection in the email field", async () => {
    await createUser();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: { $ne: "" }, password: "anything" });
    expect(res.status).toBe(400);
  });
});

describe("authenticate", () => {
  it("requires a token", async () => {
    const res = await request(app).get("/api/users/me");
    expect(res.status).toBe(401);
  });

  it("rejects a token signed with another secret", async () => {
    const { id } = await createUser();
    const forged = jwt.sign({}, "some-other-secret-that-is-long-enough", {
      subject: id,
    });
    const res = await request(app).get("/api/users/me").set(bearer(forged));
    expect(res.status).toBe(401);
  });

  it("locks out a deleted user immediately", async () => {
    const { user, token } = await createUser();
    await User.deleteOne({ _id: user._id });

    const res = await request(app).get("/api/users/me").set(bearer(token));
    expect(res.status).toBe(401);
  });

  it("applies a demotion on the next request", async () => {
    await createUser({ role: "admin" });
    const { user, token } = await createUser({ role: "admin" });
    await request(app).get("/api/users").set(bearer(token)).expect(200);

    await User.updateOne({ _id: user._id }, { role: "user" });
    await request(app).get("/api/users").set(bearer(token)).expect(403);
  });
});

describe("health check", () => {
  it("answers without authentication", async () => {
    const res = await request(app).get("/api/health").expect(200);
    expect(res.body).toEqual({ data: { status: "ok" } });
  });
});
