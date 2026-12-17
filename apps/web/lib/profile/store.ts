import type { SupabaseServerClient } from "@/lib/prescriptions/batches";
import {
  emptyProfile,
  type PatientProfile,
  type PatientProfileValues,
} from "./schema";

const columns = [...Object.keys(emptyProfile), "version", "updated_at"].join(
  ",",
);

export async function getPatientProfile(
  supabase: SupabaseServerClient,
  userId: string,
) {
  return supabase
    .from("patient_profiles")
    .select(columns)
    .eq("user_id", userId)
    .maybeSingle()
    .overrideTypes<PatientProfile, { merge: false }>();
}

export function savePatientProfile(
  supabase: SupabaseServerClient,
  userId: string,
  version: string | null,
  values: PatientProfileValues,
) {
  if (!version) {
    return supabase
      .from("patient_profiles")
      .insert(values)
      .select(columns)
      .single()
      .overrideTypes<PatientProfile, { merge: false }>();
  }

  return supabase
    .from("patient_profiles")
    .update(values)
    .eq("user_id", userId)
    .eq("version", version)
    .select(columns)
    .maybeSingle()
    .overrideTypes<PatientProfile, { merge: false }>();
}
