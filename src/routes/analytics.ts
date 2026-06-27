import { Router } from "express";
import { feedbackStore, analyticsEvents } from "./_stores.js";

const router = Router();

// API Route: Post analytics tracking event
router.post("/api/analytics/track", (req, res) => {
  const { eventName } = req.body;
  if (eventName && eventName in analyticsEvents) {
    (analyticsEvents as any)[eventName]++;
  }
  return res.json({ success: true, count: eventName ? (analyticsEvents as any)[eventName] : null });
});

// API Route: Get global analytics & recent feedback
router.get("/api/analytics/dashboard", (req, res) => {
  return res.json({
    events: analyticsEvents,
    feedbacks: feedbackStore
  });
});

export default router;
