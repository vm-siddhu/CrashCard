import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CANDIDATE_PATHS = [
  path.resolve(process.cwd(), "bench/results.json"),
  path.resolve(__dirname, "../../../../bench/results.json")
];

async function readBenchResultsFile() {
  for (const candidate of CANDIDATE_PATHS) {
    try {
      const raw = await readFile(candidate, "utf8");
      return JSON.parse(raw);
    } catch (err) {
      if (err && typeof err === "object" && err.code === "ENOENT") {
        continue;
      }
      throw err;
    }
  }
  return null;
}

export const benchmarksRouter = Router();

benchmarksRouter.get("/benchmarks", async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const results = await readBenchResultsFile();
    if (!results) {
      res.status(200).json({
        available: false,
        message: "not measured yet",
        results: null
      });
      return;
    }
    res.status(200).json({
      available: true,
      results
    });
  } catch (err) {
    next(err);
  }
});
