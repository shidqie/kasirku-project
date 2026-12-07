import { env } from "./config/env.js";
import { buildApp } from "./app.js";
import { startQrisHeartbeatJob } from "./jobs/qris-heartbeat.job.js";

async function start() {
  const app = await buildApp();
  startQrisHeartbeatJob();

  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
    console.log(`Kasirku backend berjalan di http://localhost:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
