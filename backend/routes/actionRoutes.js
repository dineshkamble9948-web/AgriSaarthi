import express from "express";
import protect from "../middleware/authMiddleware.js";
import { getNextBestActions } from "../controllers/actionController.js";

const router = express.Router();

router.use(protect);
router.get("/next", getNextBestActions);

export default router;
