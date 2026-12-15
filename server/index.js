const config = require('./config');
const { createStore } = require('./store');
const { createApp } = require('./app');

(async () => {
  const store = await createStore(config);
  const app = createApp({ config, store });
  const server = app.listen(config.port, () => {
    console.log(`[server] http://localhost:${config.port}`);
  });
  const shutdown = async () => { server.close(); await store.close(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
