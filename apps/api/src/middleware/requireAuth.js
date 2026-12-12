import { loadEnv } from "../config/env.js";
import { verifyUserToken } from "../services/authService.js";
import { HttpError } from "./errorHandler.js";

export async function requireAuth(req, _res, next) {
  try {
    const header = req.header("authorization") || "";
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match || !match[1]) {
      throw new HttpError(401, "UNAUTHORIZED", "Sign in required.");
    }

    const user = await verifyUserToken(loadEnv(), match[1].trim());
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
