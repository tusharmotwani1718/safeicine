import { createHash } from "node:crypto";
import type { PostgrestError } from "@supabase/supabase-js";
import type {
  PrescriptionBatch,
  SupabaseServerClient,
} from "@/lib/prescriptions/batches";
import type { ExtractionRow } from "@/lib/prescriptions/extractions";
import {
  currentVerification,
  initialReview,
  verificationInput,
} from "@/lib/prescriptions/verification";
import type { ManualValues, PrescriptionSource, UseStatus } from "./schema";
import type {
  MedicationList,
  PrescriptionGroup,
  PrescriptionMedication,
} from "./types";

type Upload = Pick<PrescriptionBatch, "id" | "created_at" | "photo_extensions">;
type Photo = Pick<
  ExtractionRow,
  "position" | "status" | "result" | "review" | "verification"
> & { batch_id: string };
type Usage = {
  batch_id: string;
  position: number;
  medicine_index: number;
  status: UseStatus;
  source_token: string;
  version: string;
};
type ManualRow = {
  id: string;
  name: string;
  strength: string | null;
  dosage_form: string | null;
  quantity: string | null;
  frequency: string | null;
  catalog_medicine_id: number | null;
  catalog_name: string | null;
  status: UseStatus;
  version: string;
};
type Confirmation = { snapshot: string; confirmed_at: string };

const pageSize = 100;
const manualColumns =
  "id,name,strength,dosage_form,quantity,frequency,catalog_medicine_id,catalog_name,status,version";

async function collect<T>(
  page: (
    offset: number,
  ) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await page(offset);
    if (error || !data) throw new Error("Could not load medication list");
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function photoKey(batchId: string, position: number) {
  return `${batchId}/${position}`;
}

export function prescriptionMedicine(
  photo: Pick<Photo, "result" | "review" | "verification">,
  location: Omit<PrescriptionSource, "sourceToken">,
  usage?: Pick<Usage, "status" | "source_token" | "version">,
): PrescriptionMedication | null {
  const extracted = photo.result?.medicines[location.index];
  if (!photo.result || !extracted) return null;

  const values = (photo.review ?? initialReview(photo.result)).medicines[
    location.index
  ];
  if (!values) return null;
  const verification = currentVerification(
    values,
    photo.verification?.[location.index],
  );
  const rawName = extracted.fields.name.raw;
  const sourceToken = fingerprint([
    verificationInput(values),
    rawName,
    verification.catalog?.status === "confirmed"
      ? verification.catalog.medicineId
      : null,
  ]);

  return {
    source: { ...location, sourceToken },
    values,
    rawName,
    verification,
    status: usage?.source_token === sourceToken ? usage.status : null,
    version: usage?.version ?? null,
  };
}

export async function getMedicationList(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<MedicationList> {
  const [uploads, photos, usage, manualRows, confirmation] = await Promise.all([
    collect<Upload>((offset) =>
      supabase
        .from("prescription_batches")
        .select("id,created_at,photo_extensions")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + pageSize - 1)
        .overrideTypes<Upload[], { merge: false }>(),
    ),
    collect<Photo>((offset) =>
      supabase
        .from("prescription_photo_extractions")
        .select("batch_id,position,status,result,review,verification")
        .eq("user_id", userId)
        .order("batch_id")
        .order("position")
        .range(offset, offset + pageSize - 1)
        .overrideTypes<Photo[], { merge: false }>(),
    ),
    collect<Usage>((offset) =>
      supabase
        .from("prescription_medication_usage")
        .select("batch_id,position,medicine_index,status,source_token,version")
        .eq("user_id", userId)
        .order("batch_id")
        .order("position")
        .order("medicine_index")
        .range(offset, offset + pageSize - 1)
        .overrideTypes<Usage[], { merge: false }>(),
    ),
    collect<ManualRow>((offset) =>
      supabase
        .from("manual_medications")
        .select(manualColumns)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + pageSize - 1)
        .overrideTypes<ManualRow[], { merge: false }>(),
    ),
    supabase
      .from("medication_list_confirmations")
      .select("snapshot,confirmed_at")
      .eq("user_id", userId)
      .maybeSingle()
      .overrideTypes<Confirmation, { merge: false }>(),
  ]);

  if (confirmation.error)
    throw new Error("Could not load medication confirmation");

  const photosByKey = new Map(
    photos.map((photo) => [photoKey(photo.batch_id, photo.position), photo]),
  );
  const usageByKey = new Map(
    usage.map((item) => [
      `${photoKey(item.batch_id, item.position)}/${item.medicine_index}`,
      item,
    ]),
  );
  const prescriptions: PrescriptionGroup[] = [];
  const pendingPhotos: string[] = [];

  for (const upload of uploads) {
    for (const [index] of upload.photo_extensions.entries()) {
      const position = index + 1;
      const key = photoKey(upload.id, position);
      const photo = photosByKey.get(key);
      if (!photo?.result?.medicines.length || photo.status !== "complete") {
        pendingPhotos.push(key);
        continue;
      }

      const review = photo.review ?? initialReview(photo.result);
      const context = review.context;
      const medicines = photo.result.medicines
        .map((_, index) =>
          prescriptionMedicine(
            { ...photo, review },
            { batchId: upload.id, position, index },
            usageByKey.get(`${key}/${index}`),
          ),
        )
        .filter(
          (medicine): medicine is PrescriptionMedication => medicine !== null,
        );
      prescriptions.push({
        batchId: upload.id,
        position,
        uploadedAt: upload.created_at,
        hospital: context.hospital,
        prescriptionDate: context.prescriptionDate,
        medicines,
      });
    }
  }

  const manual = manualRows.map((row) => ({
    id: row.id,
    values: {
      name: row.name,
      strength: row.strength,
      dosageForm: row.dosage_form,
      quantity: row.quantity,
      frequency: row.frequency,
    },
    catalogId: row.catalog_medicine_id,
    catalogName: row.catalog_name,
    status: row.status,
    version: row.version,
  }));

  const prescribed = prescriptions.flatMap(({ medicines }) => medicines);
  const statuses = [
    ...prescribed.map(({ status }) => status),
    ...manual.map(({ status }) => status),
  ];
  const snapshot = fingerprint([prescribed, manual, pendingPhotos]);

  return {
    prescriptions,
    manual,
    pendingPhotoCount: pendingPhotos.length,
    snapshot,
    confirmedAt:
      confirmation.data?.snapshot === snapshot
        ? confirmation.data.confirmed_at
        : null,
    takingCount: statuses.filter((status) => status === "taking").length,
    notSureCount: statuses.filter((status) => status === "not_sure").length,
    pendingCount: statuses.filter((status) => status === null).length,
  };
}

export function insertPrescriptionStatus(
  supabase: SupabaseServerClient,
  source: PrescriptionSource,
  status: UseStatus,
) {
  return supabase.from("prescription_medication_usage").insert({
    batch_id: source.batchId,
    position: source.position,
    medicine_index: source.index,
    source_token: source.sourceToken,
    status,
  });
}

export function updatePrescriptionStatus(
  supabase: SupabaseServerClient,
  userId: string,
  source: PrescriptionSource,
  status: UseStatus,
  version: string,
) {
  return supabase
    .from("prescription_medication_usage")
    .update({
      status,
      source_token: source.sourceToken,
      version: crypto.randomUUID(),
    })
    .eq("user_id", userId)
    .eq("batch_id", source.batchId)
    .eq("position", source.position)
    .eq("medicine_index", source.index)
    .eq("version", version)
    .select("version")
    .maybeSingle();
}

export function saveManualMedication(
  supabase: SupabaseServerClient,
  userId: string,
  id: string,
  version: string | null,
  values: ManualValues,
  status: UseStatus,
  catalog: { id: number; name: string } | null,
) {
  const row = {
    name: values.name,
    strength: values.strength,
    dosage_form: values.dosageForm,
    quantity: values.quantity,
    frequency: values.frequency,
    catalog_medicine_id: catalog?.id ?? null,
    catalog_name: catalog?.name ?? null,
    status,
  };
  if (!version)
    return supabase
      .from("manual_medications")
      .insert({ id, ...row })
      .select("id")
      .single();

  return supabase
    .from("manual_medications")
    .update({ ...row, version: crypto.randomUUID() })
    .eq("user_id", userId)
    .eq("id", id)
    .eq("version", version)
    .select("id")
    .maybeSingle();
}

export function updateManualStatus(
  supabase: SupabaseServerClient,
  userId: string,
  id: string,
  status: UseStatus,
  version: string,
) {
  return supabase
    .from("manual_medications")
    .update({ status, version: crypto.randomUUID() })
    .eq("user_id", userId)
    .eq("id", id)
    .eq("version", version)
    .select("id")
    .maybeSingle();
}

export async function saveMedicationConfirmation(
  supabase: SupabaseServerClient,
  userId: string,
  snapshot: string,
): Promise<{ error: PostgrestError | null }> {
  const confirmation = { snapshot, confirmed_at: new Date().toISOString() };
  const updated = await supabase
    .from("medication_list_confirmations")
    .update(confirmation)
    .eq("user_id", userId)
    .select("snapshot")
    .maybeSingle();
  if (updated.data || updated.error) return updated;

  return supabase.from("medication_list_confirmations").insert(confirmation);
}
