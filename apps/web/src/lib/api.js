// Re-export the validated TypeScript API client so JS modules share one source of truth.
export {
  createDebugCard,
  createFixMemory,
  deleteDebugCard,
  deleteFixMemory,
  fetchDebugCard,
  getCardDeleteToken,
  listFixMemories,
  matchFixMemories,
  removeCardDeleteToken,
  requestAiDiagnosis,
  saveCardDeleteToken,
  sendFixMemoryFeedback
} from "./api.ts";
