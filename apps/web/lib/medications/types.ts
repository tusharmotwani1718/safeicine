import type {
  MedicineVerification,
  ReviewMedicine,
} from "@/lib/prescriptions/verification";
import type { ManualValues, PrescriptionSource, UseStatus } from "./schema";

export type PrescriptionMedication = {
  source: PrescriptionSource;
  values: ReviewMedicine;
  rawName: string | null;
  verification: MedicineVerification;
  status: UseStatus | null;
  version: string | null;
};

export type PrescriptionGroup = {
  batchId: string;
  position: number;
  uploadedAt: string;
  hospital: string | null;
  prescriptionDate: string | null;
  medicines: PrescriptionMedication[];
};

export type ManualMedication = {
  id: string;
  values: ManualValues;
  catalogId: number | null;
  catalogName: string | null;
  status: UseStatus;
  version: string;
};

export type MedicationList = {
  prescriptions: PrescriptionGroup[];
  manual: ManualMedication[];
  pendingPhotoCount: number;
  snapshot: string;
  confirmedAt: string | null;
  takingCount: number;
  notSureCount: number;
  pendingCount: number;
};
