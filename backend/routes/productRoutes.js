
import express from "express";
import {
  getProducts,
  createProduct,
} from "../controllers/productController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getProducts);
router.post("/", createProduct);

export default router;
