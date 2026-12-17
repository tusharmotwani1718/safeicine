import { z } from "zod";
import { getMedicationList } from "@/lib/medications/store";
import type { MedicationList } from "@/lib/medications/types";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { isSameOrigin } from "@/lib/prescriptions/requests";
import { runSafetyChecks } from "@/lib/safety/engine";
import {
  retrieveDoseEvidence,
  retrieveInteractionEvidence,
} from "@/lib/safety/label-evidence";
import type { SafetyCatalog, SafetyMedicine } from "@/lib/safety/types";

const ingredientName = z.string().trim().min(1).max(120);
const checkRequest = z.strictObject({
  snapshot: z.string().regex(/^[a-f0-9]{64}$/),
  patient: z.strictObject({
    isAdult: z.boolean().nullable(),
    needsIndividualLimit: z.boolean().nullable(),
  }),
  evidence: z
    .discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("interaction"),
        ingredients: z.tuple([ingredientName, ingredientName]),
      }),
      z.strictObject({ kind: z.literal("dose"), ingredient: ingredientName }),
    ])
    .optional(),
});

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function changedList() {
  return json(
    { error: "Your current list changed. Refresh and confirm it again." },
    409,
  );
}

function takingMedicines(list: MedicationList): SafetyMedicine[] {
  return [
    ...list.prescriptions.flatMap(({ medicines }) =>
      medicines
        .filter(({ status }) => status === "taking")
        .map(({ values, rawName, verification, source }) => {
          const catalog =
            verification.catalog?.status === "confirmed"
              ? verification.catalog
              : null;

          return {
            catalogId: catalog?.medicineId ?? null,
            name:
              catalog?.productName ??
              values.name ??
              rawName ??
              `Medicine ${source.index + 1}`,
            strength:
              verification.fields.strength?.status === "confirmed"
                ? values.strength
                : null,
            quantity:
              verification.fields.quantity?.status === "confirmed"
                ? values.quantity
                : null,
            frequency:
              verification.fields.frequency?.status === "confirmed"
                ? values.frequency
                : null,
          };
        }),
    ),
    ...list.manual
      .filter(({ status }) => status === "taking")
      .map(({ values, catalogId, catalogName }) => ({
        ...values,
        catalogId,
        name: catalogName ?? values.name,
      })),
  ];
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return json({ error: "Open Safeicine to check your medicines." }, 403);
  }

  const session = await getPrescriptionSession(true);
  if (!session) return json({ error: "Sign in to check your medicines." }, 401);

  const parsed = checkRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json({ error: "Could not read the safety check request." }, 400);

  const { snapshot, patient, evidence } = parsed.data;
  const { supabase, userId } = session;
  try {
    const list = await getMedicationList(supabase, userId);
    if (!list.confirmedAt || list.snapshot !== snapshot) return changedList();

    const taking = takingMedicines(list);
    if (!taking.length)
      return json(
        { error: "Mark at least one current medicine as Taking." },
        409,
      );

    let catalog: SafetyCatalog = { products: [], interactions: [], rules: [] };
    const productIds = [
      ...new Set(
        taking.flatMap(({ catalogId }) =>
          catalogId === null ? [] : [catalogId],
        ),
      ),
    ];
    if (productIds.length) {
      const { data, error } = await supabase.rpc(
        "get_medication_safety_catalog",
        { p_medicine_ids: productIds },
      );
      if (
        error ||
        !Array.isArray(data?.products) ||
        !Array.isArray(data.interactions) ||
        !Array.isArray(data.rules)
      )
        throw new Error("Could not read safety catalog");
      catalog = data as SafetyCatalog;

      const current = await getMedicationList(supabase, userId);
      if (!current.confirmedAt || current.snapshot !== snapshot)
        return changedList();
    }

    const results = runSafetyChecks(taking, catalog, patient, {
      notSureCount: list.notSureCount,
      pendingPhotoCount: list.pendingPhotoCount,
    });
    if (!evidence) return json(results);

    // Use only verified catalog data to make public label queries.
    let labelEvidence;
    if (evidence.kind === "interaction") {
      const [first, second] = evidence.ingredients;
      const interaction = results.interactions.find(
        ({ ingredients: [a, b] }) =>
          (a === first && b === second) || (a === second && b === first),
      );
      if (!interaction)
        return json(
          { error: "Choose an interaction from your safety check." },
          400,
        );
      labelEvidence = await retrieveInteractionEvidence(
        interaction.ingredients,
      );
    } else {
      const products = catalog.products.filter(({ ingredients }) =>
        ingredients.some(
          ({ id, name }) => id !== null && name === evidence.ingredient,
        ),
      );
      if (!products.length)
        return json(
          {
            error:
              "Choose an identified ingredient from your current medicines.",
          },
          400,
        );
      const route = products[0]?.route ?? null;
      const sharedRoute = products.every((product) => product.route === route)
        ? route
        : null;
      labelEvidence = await retrieveDoseEvidence(
        evidence.ingredient,
        sharedRoute,
      );
    }

    const current = await getMedicationList(supabase, userId);
    if (!current.confirmedAt || current.snapshot !== snapshot)
      return changedList();

    return json({ ...results, evidence: { ...evidence, ...labelEvidence } });
  } catch {
    return json(
      { error: "Could not check your medicines right now. Try again." },
      503,
    );
  }
}
