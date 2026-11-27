import jwt from "jsonwebtoken";

const authMiddleware = (req, res, next) => {
  const authorization = req.headers.authorization;

  // Temporary diagnostic logging. Never log the actual token.
  console.log("Backend auth check:", {
    method: req.method,
    path: req.originalUrl,
    authorizationPresent: Boolean(authorization),
    startsWithBearer:
      authorization?.startsWith("Bearer ") ?? false,
  });

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authentication required. Please log in.",
    });
  }

  const token = authorization.slice(7);

  try {
    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing from backend environment.");
      return res.status(500).json({
        message: "Server authentication is not configured.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.sellerId) {
      return res.status(401).json({
        message: "Invalid authentication token.",
      });
    }

    req.sellerId = decoded.sellerId;
    next();
  } catch (error) {
    console.error("JWT verification failed:", error.message);

    return res.status(401).json({
      message: "Invalid or expired token. Please log in again.",
    });
  }
};

export default authMiddleware;
