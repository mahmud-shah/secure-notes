// Runs before each test file loads, so src/config/env.js sees these values.
// MONGO_URI comes from globalSetup.
process.env.NODE_ENV = "test";
process.env.PORT = "3999";
process.env.JWT_SECRET = "test-secret-that-is-long-enough-for-hs256";
process.env.JWT_EXPIRES_IN = "1h";
