import { z } from "zod";

export const strongPasswordSchema = z
  .string({ required_error: "Password is required" })
  .min(8, "Password must be at least 8 characters and contain at least one uppercase letter, one lowercase letter, one number, and one special character.")
  .refine(
    (val) =>
      /[A-Za-z]/.test(val) &&
      /[0-9]/.test(val) &&
      /[A-Z]/.test(val) &&
      /[a-z]/.test(val) &&
      /[^A-Za-z0-9]/.test(val) &&
      !/^[A-Za-z]+$/.test(val) &&
      !/^[0-9]+$/.test(val),
    {
      message:
        "Password must be at least 8 characters and contain at least one uppercase letter, one lowercase letter, one number, and one special character."
    }
  );

export const registerSchema = z.object({
  name: z
    .string({ required_error: "Please provide all required fields" })
    .trim()
    .min(2, "Name must contain between 2 and 80 characters")
    .max(80, "Name must contain between 2 and 80 characters"),
  email: z
    .string({ required_error: "Please provide all required fields" })
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  password: strongPasswordSchema
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Email and password are required" })
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  password: z
    .string({ required_error: "Email and password are required" })
    .min(1, "Email and password are required")
});

const optionalCoordinate = (min, max, label) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : Number(val)),
    z
      .number({ invalid_type_error: `${label} must be a valid number.` })
      .min(min, `${label} must be between ${min} and ${max}.`)
      .max(max, `${label} must be between ${min} and ${max}.`)
      .nullable()
      .optional()
  );

export const locationUpdateSchema = z.object({
  state: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  taluk: z.string().trim().max(100).optional(),
  village: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  farmLocation: z.string().trim().max(250).optional(),
  latitude: optionalCoordinate(-90, 90, "Latitude"),
  longitude: optionalCoordinate(-180, 180, "Longitude")
});

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain between 2 and 80 characters")
    .max(80, "Name must contain between 2 and 80 characters")
    .optional(),
  phoneNumber: z.string().trim().max(25).optional(),
  preferredLanguage: z.enum(["en", "kn", "hi"]).optional(),
  state: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  taluk: z.string().trim().max(100).optional(),
  village: z.string().trim().max(120).optional(),
  city: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  farmLocation: z.string().trim().max(250).optional(),
  latitude: optionalCoordinate(-90, 90, "Latitude"),
  longitude: optionalCoordinate(-180, 180, "Longitude"),
  totalLandArea: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
    z.number().min(0, "Total land area must be 0 or greater.").optional()
  ),
  farmingHistory: z.array(z.record(z.string(), z.any())).optional()
});

const optionalPositiveNumber = (label) =>
  z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
    z.number({ invalid_type_error: `${label} must be a valid number.` }).optional()
  );

export const farmSchema = z.object({
  farmName: z
    .string({ required_error: "Farm name and location are required." })
    .trim()
    .min(2, "Farm name must be between 2 and 100 characters.")
    .max(100, "Farm name must be between 2 and 100 characters."),
  location: z
    .string({ required_error: "Farm name and location are required." })
    .trim()
    .min(1, "Farm name and location are required.")
    .max(200),
  state: z.string().trim().max(100).optional(),
  village: z.string().trim().max(120).optional(),
  district: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional(),
  latitude: optionalCoordinate(-90, 90, "Latitude"),
  longitude: optionalCoordinate(-180, 180, "Longitude"),
  boundary: z.any().nullable().optional(),
  area: optionalPositiveNumber("Area"),
  areaUnit: z.enum(["acres", "hectares"]).optional().default("acres"),
  soilType: z.string().trim().max(80).optional(),
  ph: optionalPositiveNumber("pH"),
  nitrogen: optionalPositiveNumber("Nitrogen"),
  phosphorus: optionalPositiveNumber("Phosphorus"),
  potassium: optionalPositiveNumber("Potassium"),
  waterSource: z.string().trim().max(80).optional(),
  irrigationType: z.enum(["Drip", "Sprinkler", "Flood", "Rainfed", "Other", "Unknown"]).optional().default("Unknown"),
  farmId: z.string().optional(),
  createNew: z.boolean().optional()
}).refine(
  (data) => data.boundary != null || (typeof data.area === "number" && Number.isFinite(data.area) && data.area > 0),
  { message: "Farm area must be greater than 0.", path: ["area"] }
);

export const plotSchema = z.object({
  plotName: z
    .string({ required_error: "Plot name is required." })
    .trim()
    .min(1, "Plot name is required.")
    .max(100, "Plot name must be at most 100 characters."),
  latitude: optionalCoordinate(-90, 90, "Latitude"),
  longitude: optionalCoordinate(-180, 180, "Longitude"),
  boundary: z.any().nullable().optional(),
  area: optionalPositiveNumber("Area"),
  areaUnit: z.enum(["acres", "hectares"]).optional().default("acres"),
  currentCrop: z.string().trim().max(100).optional(),
  soilType: z.string().trim().max(80).optional(),
  previousCrops: z.union([z.array(z.string()), z.string()]).optional(),
  locationName: z.string().trim().max(200).optional(),
  farmingHistory: z.array(z.any()).optional(),
  irrigationType: z.enum(["Drip", "Sprinkler", "Flood", "Rainfed", "Other", "Unknown"]).optional().default("Unknown")
}).refine(
  (data) => data.boundary != null || (typeof data.area === "number" && Number.isFinite(data.area) && data.area > 0),
  { message: "Plot area must be greater than 0.", path: ["area"] }
);

export const plotUpdateSchema = z.object({
  plotName: z.string().trim().min(1, "Plot name is required.").max(100).optional(),
  latitude: optionalCoordinate(-90, 90, "Latitude"),
  longitude: optionalCoordinate(-180, 180, "Longitude"),
  boundary: z.any().nullable().optional(),
  area: optionalPositiveNumber("Area"),
  areaUnit: z.enum(["acres", "hectares"]).optional(),
  currentCrop: z.string().trim().max(100).optional(),
  soilType: z.string().trim().max(80).optional(),
  previousCrops: z.union([z.array(z.string()), z.string()]).optional(),
  locationName: z.string().trim().max(200).optional(),
  farmingHistory: z.array(z.any()).optional(),
  irrigationType: z.enum(["Drip", "Sprinkler", "Flood", "Rainfed", "Other", "Unknown"]).optional()
});

export function formatZodError(zodError) {
  const firstIssue = zodError.issues?.[0];
  return firstIssue?.message || "Invalid request payload.";
}
