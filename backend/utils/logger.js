import pino from "pino";

const logger = pino({
  level: process.env.NODE_ENV === "test" ? "silent" : (process.env.LOG_LEVEL || "info"),
  base: { service: "agrisaarthi-backend" },
  timestamp: pino.stdTimeFunctions.isoTime
});

export default logger;
