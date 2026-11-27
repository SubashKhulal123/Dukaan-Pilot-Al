import Product from "../models/Product.js";

export const getProducts = async (req, res) => {
  try {
    const products = await Product.find({
      seller: req.sellerId,
    }).sort({ createdAt: -1 });

    return res.json(products);
  } catch (error) {
    console.error("Fetch products error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch products.",
    });
  }
};

export const createProduct = async (req, res) => {
  try {
    const { name, sku, price, stock, category } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof sku !== "string" ||
      !sku.trim() ||
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      return res.status(400).json({
        message:
          "Enter a product name, SKU, valid price, and whole-number stock.",
      });
    }

    const product = await Product.create({
      seller: req.sellerId,
      name: name.trim(),
      sku: sku.trim(),
      price,
      stock,
      category,
    });

    return res.status(201).json(product);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "A product with that unique SKU already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: error.message,
      });
    }

    console.error("Create product error:", error.message);

    return res.status(500).json({
      message: "Failed to create product.",
    });
  }
};

