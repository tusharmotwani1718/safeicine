import { searchMedicines } from "@/lib/medicines/search";
import { medicationCommand } from "@/lib/medications/schema";
import {
  getMedicationList,
  insertPrescriptionStatus,
  prescriptionMedicine,
  saveManualMedication,
  saveMedicationConfirmation,
  updateManualStatus,
  updatePrescriptionStatus,
} from "@/lib/medications/store";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { getExtraction } from "@/lib/prescriptions/extractions";
import { isSameOrigin } from "@/lib/prescriptions/requests";
import {
  hasCatalogConflict,
  sameCatalogInput,
  verificationInput,
} from "@/lib/prescriptions/verification";

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function stale(
  message = "The medication list changed. Refresh and try again.",
) {
  return json({ error: message }, 409);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return json({ error: "Open Safeicine to update your medicines." }, 403);

  const session = await getPrescriptionSession(true);
  if (!session)
    return json({ error: "Sign in to update your medicines." }, 401);

  const parsed = medicationCommand.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return json(
      {
        error: "Check the medicine details and your selection, then try again.",
      },
      400,
    );

  const command = parsed.data;
  const { supabase, userId } = session;

  switch (command.action) {
    case "prescription_status": {
      const { source, version, status } = command;
      const { data: photo, error } = await getExtraction(supabase, {
        userId,
        batchId: source.batchId,
        position: source.position,
      });
      if (error)
        return json(
          { error: "Could not load the prescription medicine." },
          503,
        );
      const medicine =
        photo?.status === "complete"
          ? prescriptionMedicine(photo, source)
          : null;
      if (!medicine)
        return json({ error: "Prescription medicine not found." }, 404);
      if (medicine.source.sourceToken !== source.sourceToken) {
        return stale(
          "This prescription medicine was updated. Refresh and confirm its status again.",
        );
      }

      if (!version) {
        const { error } = await insertPrescriptionStatus(
          supabase,
          source,
          status,
        );
        if (error?.code === "23505") return stale();
        if (error)
          return json({ error: "Could not save the medicine status." }, 503);
      } else {
        const updated = await updatePrescriptionStatus(
          supabase,
          userId,
          source,
          status,
          version,
        );
        if (updated.error)
          return json({ error: "Could not save the medicine status." }, 503);
        if (!updated.data) return stale();
      }
      return json({ saved: true });
    }

    case "manual_status": {
      const updated = await updateManualStatus(
        supabase,
        userId,
        command.id,
        command.status,
        command.version,
      );
      if (updated.error)
        return json({ error: "Could not save the medicine status." }, 503);
      if (!updated.data) return stale();
      return json({ saved: true });
    }

    case "manual_save": {
      const { id, version, values, status, catalog } = command;
      let product: { id: number; name: string } | null = null;
      if (catalog?.status === "confirmed") {
        if (!sameCatalogInput(catalog.input, verificationInput(values))) {
          return json(
            {
              error:
                "The details changed. Find a new catalog match or choose Not sure.",
            },
            400,
          );
        }
        const { candidates, error } = await searchMedicines(supabase, values);
        if (error)
          return json(
            { error: "Could not verify the catalog match. Try again." },
            503,
          );
        const match = candidates?.find(
          (candidate) => candidate.id === catalog.medicineId,
        );
        if (!match || hasCatalogConflict(match)) {
          return json(
            {
              error:
                "Check the catalog match against the medicine packaging or choose Not sure.",
            },
            400,
          );
        }
        product = { id: match.id, name: match.name };
      }

      const saved = await saveManualMedication(
        supabase,
        userId,
        id,
        version,
        values,
        status,
        product,
      );
      if (saved.error?.code === "23505") return stale();
      if (saved.error)
        return json({ error: "Could not save this medicine. Try again." }, 503);
      if (!saved.data) return stale();
      return json({ saved: true }, version ? 200 : 201);
    }

    case "confirm": {
      let current;
      try {
        current = await getMedicationList(supabase, userId);
      } catch {
        return json(
          { error: "Could not check your current medication list. Try again." },
          503,
        );
      }

      if (current.snapshot !== command.snapshot) return stale();
      if (current.pendingCount) {
        return json(
          {
            error:
              "Choose Taking, Not taking, or Not sure for each prescription medicine first.",
          },
          409,
        );
      }
      if (current.confirmedAt) return json({ saved: true });

      const saved = await saveMedicationConfirmation(
        supabase,
        userId,
        command.snapshot,
      );
      if (saved.error?.code === "23505") return stale();
      if (saved.error)
        return json(
          { error: "Could not confirm your medication list. Try again." },
          503,
        );
      return json({ saved: true });
    }
  }
}
