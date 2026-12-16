import { z } from "zod";
import { catalogDecision } from "@/lib/prescriptions/verification";

export const useStatus = z.enum(["taking", "not_taking", "not_sure"]);
export type UseStatus = z.infer<typeof useStatus>;

export const statusLabels: Record<UseStatus, string> = {
  taking: "Taking",
  not_taking: "Not taking",
  not_sure: "Not sure",
};

const id = z.uuid();
const version = z.uuid().nullable();
const token = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().trim().min(1).max(500);

export const prescriptionSource = z.strictObject({
  batchId: id,
  position: z.number().int().min(1).max(2147483647),
  index: z.number().int().min(0).max(2147483647),
  sourceToken: token,
});

const manualValues = z.strictObject({
  name: text,
  strength: text.nullable(),
  dosageForm: text.nullable(),
  quantity: text.nullable(),
  frequency: text.nullable(),
});

export type ManualValues = z.infer<typeof manualValues>;
export type PrescriptionSource = z.infer<typeof prescriptionSource>;

export const medicationCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("prescription_status"),
    source: prescriptionSource,
    status: useStatus,
    version,
  }),
  z.strictObject({
    action: z.literal("manual_status"),
    id,
    status: useStatus,
    version: z.uuid(),
  }),
  z.strictObject({
    action: z.literal("manual_save"),
    id,
    version,
    values: manualValues,
    status: useStatus,
    catalog: catalogDecision.nullable(),
  }),
  z.strictObject({
    action: z.literal("confirm"),
    snapshot: token,
  }),
]);
