import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PhotoExtension } from "./photos";

export type SupabaseServerClient = NonNullable<
  Awaited<ReturnType<typeof createSupabaseServerClient>>
>;

export type PrescriptionBatch = {
  id: string;
  storage_id: string;
  photo_extensions: PhotoExtension[];
  created_at: string;
};

const batchColumns = "id,storage_id,photo_extensions,created_at";

export async function getPrescriptionSession(writeCookies = false) {
  const supabase = await createSupabaseServerClient({ writeCookies });
  if (!supabase) return null;

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return null;

  return { supabase, userId: data.claims.sub, email: data.claims.email };
}

export function getBatch(
  supabase: SupabaseServerClient,
  userId: string,
  id: string,
) {
  return supabase
    .from("prescription_batches")
    .select(batchColumns)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<PrescriptionBatch, { merge: false }>();
}

export function listBatches(
  supabase: SupabaseServerClient,
  userId: string,
  offset: number,
  pageSize: number,
) {
  return supabase
    .from("prescription_batches")
    .select("id,photo_extensions,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize)
    .overrideTypes<Omit<PrescriptionBatch, "storage_id">[], { merge: false }>();
}

export function saveBatch(
  supabase: SupabaseServerClient,
  id: string,
  storageId: string,
  extensions: PhotoExtension[],
) {
  return supabase.from("prescription_batches").insert({
    id,
    storage_id: storageId,
    photo_extensions: extensions,
  });
}

export function formatUploadDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}
