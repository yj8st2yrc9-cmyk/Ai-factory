import { config } from "./config.js";
import { createApp } from "./app.js";
import { getTaskStore, recoverInterruptedTasks } from "./task-store.js";

const app = createApp();

try {
  const recoveredTaskIds = await recoverInterruptedTasks(getTaskStore());
  if (recoveredTaskIds.length) {
    app.log.warn({ taskIds: recoveredTaskIds, automaticResume: false }, "Marked unfinished task histories as interrupted");
  }
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
