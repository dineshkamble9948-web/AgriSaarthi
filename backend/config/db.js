
import mongoose from "mongoose";
import { setFallbackMode } from "./fallbackStore.js";

const connectDB = async () => {
  const isProduction = process.env.NODE_ENV === "production";

  if (!process.env.MONGO_URI) {
    if (isProduction) {
      throw new Error("FATAL: MONGO_URI is required in production. Refusing to start in fallback mode.");
    }
    console.warn("MongoDB connection string not configured. Running in local fallback mode.");
    setFallbackMode(true);
    return false;
  }

  try {
    const connection = await mongoose.connect(process.env.MONGO_URI);
    setFallbackMode(false);
    console.log(`MongoDB connected: ${connection.connection.host}`);
    return true;
  } catch (error) {
    if (isProduction) {
      throw new Error(`FATAL: MongoDB connection failed in production: ${error.message}`);
    }
    console.warn("MongoDB connection failed. Falling back to local in-memory storage.");
    console.warn(error.message);
    setFallbackMode(true);
    return false;
  }
};

export default connectDB;
