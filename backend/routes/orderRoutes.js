import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";

import {
  getOrders,
  createOrder,
} from "../controllers/orderController.js";

import {
  updateOrderStatus,
  cancelOrder,
  getStockMovements,
} from "../controllers/orderManagementController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/stock-movements", getStockMovements);
router.patch("/:id/status", updateOrderStatus);
router.post("/:id/cancel", cancelOrder);

router.get("/", getOrders);
router.post("/", createOrder);

export default router;

