import mongoose from "mongoose";
import logger from "../utils/logger.js";
import { setFallbackMode } from "./fallbackStore.js";

const connectDB = async () => {
  const isProduction = process.env.NODE_ENV === "production";

  if (!process.env.MONGO_URI) {
    if (isProduction) {
      throw new Error("FATAL: MONGO_URI is required in production. Refusing to start in fallback mode.");
    }
    logger.warn("MongoDB connection string not configured. Running in local fallback mode.");
    setFallbackMode(true);
    return false;
  }

  try {
    const connection = await mongoose.connect(process.env.MONGO_URI);
    setFallbackMode(false);
    logger.info({ host: connection.connection.host }, "MongoDB connected");
    return true;
  } catch (error) {
    if (isProduction) {
      throw new Error(`FATAL: MongoDB connection failed in production: ${error.message}`);
    }
    logger.warn({ err: error.message }, "MongoDB connection failed. Falling back to local in-memory storage.");
    setFallbackMode(true);
    return false;
  }
};

export default connectDB;
