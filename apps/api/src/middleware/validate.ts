import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";

export function validateBody<T>(schema: z.ZodType<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const fields = parsed.error.issues
        .slice(0, 5)
        .map((issue) => issue.path.join(".") || "body")
        .join(", ");
      res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: `Invalid request payload (${fields}).`
        }
      });
      return;
    }

    req.body = parsed.data;
    next();
  };
}
