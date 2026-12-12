import { scrub, type FixMemory } from "@crashcard/core";
import type { AppEnv } from "../config/env.js";
import { getSupabaseAdminClient } from "../lib/supabase.js";
import { HttpError } from "../middleware/errorHandler.js";

interface FixMemoryDbRow {
  id: string;
  owner_id: string;
  exact_key: string;
  class_key: string | null;
  error_title: string;
  note: string;
  project_label: string | null;
  tool_hint: string | null;
  worked_count: number;
  failed_count: number;
  created_at: string;
}

export interface CreateFixMemoryInput {
  ownerId: string;
  exactKey: string;
  classKey?: string | null;
  errorTitle: string;
  note: string;
  projectLabel?: string | null;
  toolHint?: string | null;
}

function mapDbRowToFixMemory(row: FixMemoryDbRow): FixMemory {
  return {
    id: row.id,
    ownerId: row.owner_id,
    exactKey: row.exact_key,
    classKey: row.class_key,
    errorTitle: row.error_title,
    note: row.note,
    projectLabel: row.project_label,
    toolHint: row.tool_hint,
    workedCount: row.worked_count,
    failedCount: row.failed_count,
    createdAt: row.created_at
  };
}

export function scrubSingleLineField(value: string, maxLength: number): string {
  const oneLine = value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  const scrubbed = scrub(oneLine).text.trim();
  return scrubbed.slice(0, maxLength);
}

export async function createFixMemory(
  env: AppEnv,
  input: CreateFixMemoryInput
): Promise<FixMemory> {
  const supabase = getSupabaseAdminClient(env);

  const safeNote = scrubSingleLineField(input.note, 200);
  if (safeNote.length === 0) {
    throw new HttpError(400, "INVALID_NOTE", "Fix note cannot be empty.");
  }

  const safeTitle = scrubSingleLineField(input.errorTitle, 180) || "Crash error";
  const safeProject = input.projectLabel
    ? scrubSingleLineField(input.projectLabel, 80) || null
    : null;
  const safeToolHint = input.toolHint
    ? scrubSingleLineField(input.toolHint, 80) || null
    : null;
  const safeClassKey = input.classKey ? input.classKey.trim().slice(0, 64) || null : null;

  // Guard against duplicate rapid inserts for the same device + exact fingerprint + note.
  const duplicateCutoffIso = new Date(Date.now() - 60_000).toISOString();
  const { data: recentDuplicate, error: dupErr } = await supabase
    .from("fix_memories")
    .select("*")
    .eq("owner_id", input.ownerId)
    .eq("exact_key", input.exactKey)
    .eq("note", safeNote)
    .gte("created_at", duplicateCutoffIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<FixMemoryDbRow>();

  if (!dupErr && recentDuplicate) {
    return mapDbRowToFixMemory(recentDuplicate);
  }

  const { data, error } = await supabase
    .from("fix_memories")
    .insert({
      owner_id: input.ownerId,
      exact_key: input.exactKey,
      class_key: safeClassKey,
      error_title: safeTitle,
      note: safeNote,
      project_label: safeProject,
      tool_hint: safeToolHint
    })
    .select("*")
    .single<FixMemoryDbRow>();

  if (error || !data) {
    console.error("Supabase fix_memories insert error:", error?.code, error?.message);
    throw new HttpError(500, "MEMORY_SAVE_FAILED", "Could not save fix memory.");
  }

  return mapDbRowToFixMemory(data);
}

export async function matchFixMemoriesByDevice(
  env: AppEnv,
  ownerId: string,
  exactKey?: string,
  classKey?: string
): Promise<{ matchType: "exact" | "class" | "none"; matches: FixMemory[] }> {
  const supabase = getSupabaseAdminClient(env);

  if (exactKey && exactKey.trim().length > 0) {
    const { data: exactRows, error: exactErr } = await supabase
      .from("fix_memories")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("exact_key", exactKey.trim())
      .order("created_at", { ascending: false })
      .limit(10)
      .returns<FixMemoryDbRow[]>();

    if (exactErr) {
      throw new HttpError(500, "MEMORY_MATCH_FAILED", "Could not match fix memories.");
    }

    if (exactRows && exactRows.length > 0) {
      return {
        matchType: "exact",
        matches: exactRows.map(mapDbRowToFixMemory)
      };
    }
  }

  if (classKey && classKey.trim().length > 0 && classKey.trim() !== "HTTP_5XX") {
    const { data: classRows, error: classErr } = await supabase
      .from("fix_memories")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("class_key", classKey.trim())
      .order("created_at", { ascending: false })
      .limit(10)
      .returns<FixMemoryDbRow[]>();

    if (classErr) {
      throw new HttpError(500, "MEMORY_MATCH_FAILED", "Could not match fix memories.");
    }

    if (classRows && classRows.length > 0) {
      return {
        matchType: "class",
        matches: classRows.map(mapDbRowToFixMemory)
      };
    }
  }

  return { matchType: "none", matches: [] };
}

export async function listFixMemoriesByDevice(
  env: AppEnv,
  ownerId: string
): Promise<FixMemory[]> {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("fix_memories")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<FixMemoryDbRow[]>();

  if (error) {
    throw new HttpError(500, "MEMORY_LIST_FAILED", "Could not list fix memories.");
  }

  return (data ?? []).map(mapDbRowToFixMemory);
}

export async function recordFixMemoryFeedback(
  env: AppEnv,
  ownerId: string,
  memoryId: string,
  worked: boolean
): Promise<FixMemory | null> {
  const supabase = getSupabaseAdminClient(env);
  const { data: existing, error: fetchErr } = await supabase
    .from("fix_memories")
    .select("*")
    .eq("id", memoryId)
    .eq("owner_id", ownerId)
    .maybeSingle<FixMemoryDbRow>();

  if (fetchErr) {
    throw new HttpError(500, "MEMORY_FEEDBACK_FAILED", "Could not load fix memory.");
  }

  if (!existing) {
    return null;
  }

  const updateFields = worked
    ? { worked_count: existing.worked_count + 1 }
    : { failed_count: existing.failed_count + 1 };

  const { data: updated, error: updateErr } = await supabase
    .from("fix_memories")
    .update(updateFields)
    .eq("id", memoryId)
    .eq("owner_id", ownerId)
    .select("*")
    .single<FixMemoryDbRow>();

  if (updateErr || !updated) {
    throw new HttpError(500, "MEMORY_FEEDBACK_FAILED", "Could not update fix memory feedback.");
  }

  return mapDbRowToFixMemory(updated);
}

export async function deleteFixMemoryByDevice(
  env: AppEnv,
  ownerId: string,
  memoryId: string
): Promise<boolean> {
  const supabase = getSupabaseAdminClient(env);
  const { data, error } = await supabase
    .from("fix_memories")
    .delete()
    .eq("id", memoryId)
    .eq("owner_id", ownerId)
    .select("id");

  if (error) {
    throw new HttpError(500, "MEMORY_DELETE_FAILED", "Could not delete fix memory.");
  }

  return (data?.length ?? 0) > 0;
}
