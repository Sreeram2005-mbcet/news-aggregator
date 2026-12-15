const { createMongoStore } = require('./mongoStore');
const { createMemoryStore } = require('./memoryStore');

async function createStore(config) {
  try {
    const store = await createMongoStore(config);
    console.log(`[db] connected to MongoDB (${config.mongoDb})`);
    return store;
  } catch (err) {
    if (config.strictDb) throw err;
    console.warn(`[db] MongoDB unavailable (${err.message}).`);
    console.warn('[db] Using IN-MEMORY store — data will be lost on restart. Start MongoDB and restart to persist.');
    return createMemoryStore();
  }
}

module.exports = { createStore };
