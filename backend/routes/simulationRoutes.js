import express from "express";
import protect from "../middleware/authMiddleware.js";
import { simulateFarm } from "../controllers/simulationController.js";

const router = express.Router();

router.use(protect);
router.post("/", simulateFarm);

export default router;
