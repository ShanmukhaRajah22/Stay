import { Router, json } from "express";
import { createBookingController, handleBookingError } from "./booking.controller.ts";

export function bookingRoutes(controller: ReturnType<typeof createBookingController>) {
  const router = Router();
  router.get("/checkout/:roomTypeId", controller.checkout);
  router.post("/", json({ limit: "8kb" }), controller.reserve);
  router.post("/:id/cancel", controller.cancel);
  router.get("/", controller.list);
  router.get("/:id", controller.detail);
  router.use(handleBookingError);
  return router;
}
