import { generateCropCalendar, MAJOR_CALENDAR_CROPS } from "../services/farmingCalendarService.js";
import FarmPlot from "../models/FarmPlot.js";
import { findFarmPlotById, isFallbackMode } from "../config/fallbackStore.js";

import logger from "../utils/logger.js";
// In-memory completed tasks storage for demo/fallback mode
const completedTaskSet = new Set();

export const getFarmingCalendar = async (req, res) => {
  try {
    const { crop, sowingDate, plotId } = req.query;

    let targetCrop = crop;
    let targetSowing = sowingDate;

    if (plotId && req.user?._id) {
      const plot = isFallbackMode()
        ? findFarmPlotById(plotId, req.user._id)
        : await FarmPlot.findOne({ _id: plotId, owner: req.user._id });
      if (plot) {
        targetCrop = targetCrop || plot.currentCrop;
      }
    }

    if (!targetCrop) {
      targetCrop = "Cotton";
    }

    const userId = req.user?._id || "guest";
    const tasks = generateCropCalendar(targetCrop, targetSowing).map((task) => ({
      ...task,
      isCompleted: completedTaskSet.has(`${userId}_${task.taskId}`)
    }));
    const completedCount = tasks.filter((t) => t.isCompleted).length;
    const progressPercent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
    const currentStage = tasks.find((t) => t.isCurrentStage) || tasks[0] || null;
    const safeSowing = targetSowing || new Date().toISOString().split("T")[0];

    return res.status(200).json({
      success: true,
      source: "official_dataset",
      crop: targetCrop,
      cropKey: tasks[0]?.cropKey || "cotton",
      sowingDate: safeSowing,
      totalTasks: tasks.length,
      completedCount,
      progressPercent,
      currentStage,
      majorCrops: MAJOR_CALENDAR_CROPS,
      tasks,
      data: {
        crop: targetCrop,
        majorCrops: MAJOR_CALENDAR_CROPS,
        progressPercent,
        currentStage,
        tasks
      }
    });
  } catch (error) {
    logger.error({ err: error?.message || String(error) }, "Farming calendar error:");
    return res.status(500).json({
      success: false,
      message: "Could not generate farming calendar."
    });
  }
};

export const toggleCalendarTask = (req, res) => {
  try {
    const { taskId, isCompleted, completed } = req.body;
    if (!taskId) {
      return res.status(400).json({ success: false, message: "taskId is required." });
    }

    const mark = typeof completed === "boolean" ? completed : Boolean(isCompleted);
    const userId = req.user?._id || "guest";
    const key = `${userId}_${taskId}`;
    if (mark) {
      completedTaskSet.add(key);
    } else {
      completedTaskSet.delete(key);
    }

    return res.status(200).json({
      success: true,
      taskId,
      completed: mark,
      isCompleted: mark,
      message: mark ? "Task marked as completed." : "Task marked as pending."
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Could not update task status." });
  }
};
