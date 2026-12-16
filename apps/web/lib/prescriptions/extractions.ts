import type { PostgrestError } from "@supabase/supabase-js";
import type { SupabaseServerClient } from "./batches";
import type {
  PrescriptionExtraction,
  PrescriptionReview,
} from "./extraction-schema";
import type { MedicineVerification } from "./verification";

const table = "prescription_photo_extractions";
const columns =
  "position,status,attempt_id,lease_until,result,review,reviewed_at,verification";
const leaseMs = 120_000;

export type ExtractionRow = {
  position: number;
  status: "processing" | "complete" | "failed";
  attempt_id: string;
  lease_until: string | null;
  result: PrescriptionExtraction | null;
  review: PrescriptionReview | null;
  reviewed_at: string | null;
  verification: MedicineVerification[] | null;
};

type PhotoKey = { userId: string; batchId: string; position: number };

export function getExtraction(supabase: SupabaseServerClient, key: PhotoKey) {
  return supabase
    .from(table)
    .select(columns)
    .eq("user_id", key.userId)
    .eq("batch_id", key.batchId)
    .eq("position", key.position)
    .maybeSingle()
    .overrideTypes<ExtractionRow, { merge: false }>();
}

export async function listExtractions(
  supabase: SupabaseServerClient,
  userId: string,
  batchId: string,
) {
  const rows: ExtractionRow[] = [];
  let lastPosition = 0;

  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .eq("user_id", userId)
      .eq("batch_id", batchId)
      .gt("position", lastPosition)
      .order("position")
      .limit(100)
      .overrideTypes<ExtractionRow[], { merge: false }>();

    if (error) return { data: null, error };
    const last = data.at(-1);
    if (!last) return { data: rows, error: null };
    rows.push(...data);
    lastPosition = last.position;
    if (data.length < 100) return { data: rows, error: null };
  }
}

export async function claimExtraction(
  supabase: SupabaseServerClient,
  key: PhotoKey,
  existing: ExtractionRow | null,
): Promise<{
  data: { attempt_id: string } | null;
  error: PostgrestError | null;
} | null> {
  const now = Date.now();
  if (
    existing?.status === "complete" ||
    (existing?.status === "processing" &&
      Date.parse(existing.lease_until ?? "") > now)
  ) {
    return null;
  }

  const attempt = {
    attempt_id: crypto.randomUUID(),
    lease_until: new Date(now + leaseMs).toISOString(),
  };

  if (!existing) {
    return supabase
      .from(table)
      .insert({ ...attempt, batch_id: key.batchId, position: key.position })
      .select("attempt_id")
      .single()
      .overrideTypes<{ attempt_id: string }, { merge: false }>();
  }

  return supabase
    .from(table)
    .update({ ...attempt, status: "processing" })
    .eq("user_id", key.userId)
    .eq("batch_id", key.batchId)
    .eq("position", key.position)
    .eq("attempt_id", existing.attempt_id)
    .eq("status", existing.status)
    .select("attempt_id")
    .maybeSingle()
    .overrideTypes<{ attempt_id: string }, { merge: false }>();
}

export function finishExtraction(
  supabase: SupabaseServerClient,
  key: PhotoKey,
  attemptId: string,
  result: PrescriptionExtraction | null,
) {
  return supabase
    .from(table)
    .update({
      status: result ? "complete" : "failed",
      lease_until: null,
      result,
    })
    .eq("user_id", key.userId)
    .eq("batch_id", key.batchId)
    .eq("position", key.position)
    .eq("attempt_id", attemptId)
    .eq("status", "processing")
    .select(columns)
    .maybeSingle()
    .overrideTypes<ExtractionRow, { merge: false }>();
}

export function savePrescriptionReview(
  supabase: SupabaseServerClient,
  key: PhotoKey,
  review: PrescriptionReview,
  verification: MedicineVerification[],
  previousReview: string | null,
) {
  const reviewedAt = new Date(
    Math.max(Date.now(), previousReview ? Date.parse(previousReview) + 1 : 0),
  ).toISOString();
  const update = supabase
    .from(table)
    .update({ review, verification, reviewed_at: reviewedAt })
    .eq("user_id", key.userId)
    .eq("batch_id", key.batchId)
    .eq("position", key.position)
    .eq("status", "complete");

  return (
    previousReview
      ? update.eq("reviewed_at", previousReview)
      : update.is("reviewed_at", null)
  )
    .select(columns)
    .maybeSingle()
    .overrideTypes<ExtractionRow, { merge: false }>();
}
