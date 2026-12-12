import { Router } from "express";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { authRateLimiter } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { signInUser, signUpUser } from "../services/authService.js";

const CredentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128)
});

export const authRouter = Router();

authRouter.post("/signup", authRateLimiter, validateBody(CredentialsSchema), async (req, res, next) => {
  try {
    const result = await signUpUser(loadEnv(), req.body.email, req.body.password);
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post("/signin", authRateLimiter, validateBody(CredentialsSchema), async (req, res, next) => {
  try {
    const result = await signInUser(loadEnv(), req.body.email, req.body.password);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ user: req.user });
});
