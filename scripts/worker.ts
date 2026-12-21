// Background worker: run alongside the web app with `npm run worker`.
import { tick } from "../src/lib/publisher";

const INTERVAL = Number(process.env.WORKER_INTERVAL_SECONDS || 30) * 1000;
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

async function loop() {
  log("AlyyHash posting worker started");
  for (;;) {
    try {
      await tick(log);
    } catch (e) {
      log(`tick error: ${e instanceof Error ? e.stack : e}`);
    }
    await new Promise((r) => setTimeout(r, INTERVAL));
  }
}
loop();
