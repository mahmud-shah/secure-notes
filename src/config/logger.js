const pino = require("pino");
const env = require("./env");

const defaultLevel = env.NODE_ENV === "test" ? "silent" : "info";

module.exports = pino({ level: env.LOG_LEVEL || defaultLevel });
