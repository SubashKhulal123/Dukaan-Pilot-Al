import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";

export const getOrders = async (req, res) => {
  try {
    const orders = await Order.find({
      seller: req.sellerId,
    }).sort({ createdAt: -1 });

    return res.json(orders);
  } catch (error) {
    console.error("Fetch orders error:", error.message);
    return res.status(500).json({
      message: "Failed to fetch orders.",
    });
  }
};

export const createOrder = async (req, res) => {
  const stockChanges = [];

  try {
    const {
      customerName,
      customerPhone,
      deliveryAddress,
      items,
      notes = "",
    } = req.body;

    if (
      typeof customerName !== "string" ||
      !customerName.trim() ||
      typeof customerPhone !== "string" ||
      !customerPhone.trim() ||
      typeof deliveryAddress !== "string" ||
      !deliveryAddress.trim() ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 100 ||
      typeof notes !== "string"
    ) {
      return res.status(400).json({
        message: "Enter customer details and at least one order item.",
      });
    }

    // Combine duplicate product IDs before checking stock.
    const quantities = new Map();

    for (const item of items) {
      if (
        !mongoose.isValidObjectId(item.productId) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        return res.status(400).json({
          message: "Each item needs a valid product ID and quantity.",
        });
      }

      const id = item.productId.toString();
      quantities.set(id, (quantities.get(id) || 0) + item.quantity);
    }

    const orderItems = [];
    let total = 0;

    for (const [productId, quantity] of quantities) {
      const product = await Product.findOne({
        _id: productId,
        seller: req.sellerId,
      });

      if (!product) {
        throw Object.assign(
          new Error("A product was not found in your catalog."),
          { status: 400 }
        );
      }

      // Atomic stock check and deduction prevents overselling
      // when multiple requests compete for the same stock.
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: product._id,
          seller: req.sellerId,
          stock: { $gte: quantity },
        },
        { $inc: { stock: -quantity } },
        { new: true }
      );

      if (!updatedProduct) {
        throw Object.assign(
          new Error(`Insufficient stock for ${product.name}.`),
          { status: 409 }
        );
      }

      stockChanges.push({
        productId: product._id,
        quantity,
      });

      orderItems.push({
        product: product._id,
        name: product.name,
        sku: product.sku,
        quantity,
        unitPrice: product.price,
      });

      total += product.price * quantity;
    }

    const order = await Order.create({
      seller: req.sellerId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryAddress: deliveryAddress.trim(),
      items: orderItems,
      total,
      notes: notes.trim(),
      status: "pending",
    });

    return res.status(201).json(order);
  } catch (error) {
    // Restore stock if any later step fails.
    for (const change of stockChanges.reverse()) {
      try {
        await Product.updateOne(
          {
            _id: change.productId,
            seller: req.sellerId,
          },
          { $inc: { stock: change.quantity } }
        );
      } catch (rollbackError) {
        console.error(
          "CRITICAL: Stock rollback failed:",
          rollbackError.message
        );
      }
    }

    if (error.status) {
      return res.status(error.status).json({
        message: error.message,
      });
    }

    console.error("Create order error:", error.message);

    return res.status(500).json({
      message: "Failed to create order.",
    });
  }
};

