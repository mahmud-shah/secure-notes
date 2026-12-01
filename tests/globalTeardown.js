module.exports = async () => {
  await globalThis.mongoServer?.stop();
};
