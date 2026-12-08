import { z } from "zod";
import { runFarmSimulation } from "../services/simulationService.js";
import { getCachedLiveMandiMap } from "../services/marketPriceService.js";
import { formatZodError } from "../validators/schemas.js";

const simulationSchema = z.object({
  options: z
    .array(
      z.object({
        crop: z.string().trim().min(1, "Each crop option requires a crop name.").max(80),
        costPerAcre: z.preprocess(
          (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
          z.number().min(0).optional()
        ),
        priceOverride: z.preprocess(
          (val) => (val === "" || val === undefined || val === null ? undefined : Number(val)),
          z.number().min(0).optional()
        )
      })
    )
    .min(1, "Provide at least 1 crop option to simulate.")
    .max(3, "You can compare up to 3 crop options at a time."),
  area: z.preprocess(
    (val) => Number(val),
    z.number({ invalid_type_error: "Area must be a positive number." }).gt(0, "Area must be greater than 0.")
  ),
  irrigationMethod: z.enum(["Drip", "Sprinkler", "Flood", "Rainfed"]).default("Drip"),
  sowingMonth: z
    .enum([
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ])
    .default("June"),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  liveMarketPrices: z
    .record(
      z.string(),
      z.object({
        modalPrice: z.number().positive(),
        market: z.string().optional(),
        district: z.string().optional(),
        arrivalDate: z.string().optional()
      })
    )
    .optional(),
  priceShockPercent: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? 0 : Number(val)),
    z.number().min(-60).max(100).default(0)
  ),
  yieldFactorPercent: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? 100 : Number(val)),
    z.number().min(40).max(150).default(100)
  )
});

export const simulateFarm = (req, res) => {
  const parsed = simulationSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: formatZodError(parsed.error)
    });
  }

  const { options, area, irrigationMethod, sowingMonth, district, state, liveMarketPrices, priceShockPercent, yieldFactorPercent } = parsed.data;
  const resolvedDistrict = district || req.user?.district || "Raichur";
  const resolvedState = state || req.user?.state || "Karnataka";
  const mergedLivePrices = {
    ...getCachedLiveMandiMap({ state: resolvedState, district: resolvedDistrict }),
    ...(liveMarketPrices || {})
  };
  try {
    const output = runFarmSimulation({
      options,
      area,
      irrigationMethod,
      sowingMonth,
      district: resolvedDistrict,
      state: resolvedState,
      liveMarketPrices: mergedLivePrices,
      priceShockPercent,
      yieldFactorPercent
    });

    return res.status(200).json(output);
  } catch (err) {
    if (err?.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    throw err;
  }
};
