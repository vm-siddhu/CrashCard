import rateLimit from "express-rate-limit";

export const analyzeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many analysis requests. Please wait a minute and try again."
      }
    });
  }
});
