
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import StockMovement from "../models/StockMovement.js";

// authMiddleware sets the authenticated seller ID on req.sellerId.
const getSellerId = (req) => req.sellerId;

const allowedTransitions = {
  pending: ["confirmed"],
  confirmed: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

// PATCH /api/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  const sellerId = getSellerId(req);
  const { id } = req.params;
  const { status } = req.body;

  if (!sellerId) {
    return res.status(401).json({ message: "Unauthorized." });
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid order ID." });
  }

  const validStatuses = [
    "pending",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
  ];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid order status." });
  }

  if (status === "cancelled") {
    return res.status(400).json({
      message: "Use the cancellation endpoint to cancel an order.",
    });
  }

  try {
    const order = await Order.findOne({
      _id: id,
      seller: sellerId,
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    if (!allowedTransitions[order.status]?.includes(status)) {
      return res.status(409).json({
        message: `Cannot change order status from ${order.status} to ${status}.`,
      });
    }

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: id,
        seller: sellerId,
        status: order.status,
      },
      { $set: { status } },
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedOrder) {
      return res.status(409).json({
        message: "The order changed concurrently. Refresh and try again.",
      });
    }

    return res.json({
      message: "Order status updated.",
      order: updatedOrder,
    });
  } catch (error) {
    console.error("Update order status error:", error);

    return res.status(500).json({
      message: "Failed to update order status.",
    });
  }
};

// POST /api/orders/:id/cancel
// Works with standalone MongoDB; uses compensating rollback
// instead of a MongoDB transaction.
export const cancelOrder = async (req, res) => {
  const sellerId = getSellerId(req);
  const { id } = req.params;

  if (!sellerId) {
    return res.status(401).json({ message: "Unauthorized." });
  }

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid order ID." });
  }

  let originalStatus = null;
  let cancellationClaimed = false;
  let cancelledOrder = null;

  // Track completed writes so ordinary errors can be compensated.
  const stockAdjustments = [];
  const movementIds = [];

  try {
    const order = await Order.findOne({
      _id: id,
      seller: sellerId,
    }).lean();

    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    if (order.status === "cancelled") {
      return res.status(409).json({
        message: "This order has already been cancelled.",
      });
    }

    if (order.status === "delivered") {
      return res.status(409).json({
        message: "Delivered orders cannot be cancelled.",
      });
    }

    originalStatus = order.status;

    // Atomically claim cancellation. Only one request can win.
    cancelledOrder = await Order.findOneAndUpdate(
      {
        _id: id,
        seller: sellerId,
        status: originalStatus,
      },
      { $set: { status: "cancelled" } },
      { returnDocument: "after", runValidators: true }
    );

    if (!cancelledOrder) {
      return res.status(409).json({
        message: "The order changed concurrently. Refresh and try again.",
      });
    }

    cancellationClaimed = true;

    for (const item of order.items) {
      const productId = item.product?._id ?? item.product;
      const quantity = Number(item.quantity);

      if (
        !mongoose.isValidObjectId(productId) ||
        !Number.isFinite(quantity) ||
        quantity <= 0
      ) {
        const error = new Error(
          "The order contains an invalid product or quantity."
        );
        error.statusCode = 409;
        throw error;
      }

      // Increment stock atomically and capture its previous value.
      const productBefore = await Product.findOneAndUpdate(
        {
          _id: productId,
          seller: sellerId,
        },
        { $inc: { stock: quantity } },
        {
          returnDocument: "before",
          runValidators: true,
        }
      );

      if (!productBefore) {
        const error = new Error(
          "A product associated with this order no longer exists."
        );
        error.statusCode = 409;
        throw error;
      }

      const quantityBefore = productBefore.stock;
      const quantityAfter = quantityBefore + quantity;

      // Record the stock update immediately for error recovery.
      stockAdjustments.push({
        productId: productBefore._id,
        quantity,
      });

      const movement = await StockMovement.create({
        seller: sellerId,
        product: productBefore._id,
        order: order._id,
        type: "order_cancelled",
        quantityChange: quantity,
        quantityBefore,
        quantityAfter,
        reason: `Stock restored for cancelled order ${order._id}`,
      });

      movementIds.push(movement._id);
    }

    return res.json({
      message: "Order cancelled and stock restored.",
      order: cancelledOrder,
    });
  } catch (error) {
    console.error("Cancel order error:", error);

    if (cancellationClaimed) {
      // Best-effort compensation for ordinary operation failures.
      // Do not hide a failed rollback; it needs manual reconciliation.
      try {
        if (movementIds.length > 0) {
          await StockMovement.deleteMany({
            _id: { $in: movementIds },
            seller: sellerId,
          });
        }

        for (const adjustment of [...stockAdjustments].reverse()) {
          const rollbackResult = await Product.updateOne(
            {
              _id: adjustment.productId,
              seller: sellerId,
            },
            {
              $inc: { stock: -adjustment.quantity },
            }
          );

          if (rollbackResult.matchedCount !== 1) {
            throw new Error(
              `Could not roll back stock for product ${adjustment.productId}`
            );
          }
        }

        const restoredOrder = await Order.updateOne(
          {
            _id: id,
            seller: sellerId,
            status: "cancelled",
          },
          { $set: { status: originalStatus } }
        );

        if (restoredOrder.modifiedCount !== 1) {
          throw new Error(
            "Could not restore the original order status."
          );
        }
      } catch (rollbackError) {
        console.error(
          "CRITICAL: Cancellation rollback failed. Manual reconciliation is required.",
          rollbackError
        );

        return res.status(500).json({
          message:
            "Cancellation failed and automatic recovery was incomplete. Check stock levels, stock movements, and order status before retrying.",
        });
      }
    }

    return res.status(error.statusCode || 500).json({
      message:
        error.statusCode
          ? error.message
          : "Failed to cancel order. Any incomplete recovery must be checked before retrying.",
    });
  }
};

// GET /api/orders/stock-movements
export const getStockMovements = async (req, res) => {
  const sellerId = getSellerId(req);

  if (!sellerId) {
    return res.status(401).json({ message: "Unauthorized." });
  }

  try {
    const movements = await StockMovement.find({
      seller: sellerId,
    })
      .populate("product", "name sku")
      .populate("order", "customerName status total")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return res.json(movements);
  } catch (error) {
    console.error("Get stock movements error:", error);

    return res.status(500).json({
      message: "Failed to retrieve stock movements.",
    });
  }
};
