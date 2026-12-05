import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import connectDB from "./config/db.js";
import { createApp, validateSecurityConfig } from "./app.js";
import logger from "./utils/logger.js";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), ".env") });

validateSecurityConfig();

const app = createApp();
const PORT = Number(process.env.PORT) || 5000;

const startServer = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      logger.info({ port: PORT }, `Backend running on http://localhost:${PORT}`);
    });
  } catch (error) {
    logger.error({ err: error.message }, "Server startup aborted");
    process.exit(1);
  }
};

startServer();
