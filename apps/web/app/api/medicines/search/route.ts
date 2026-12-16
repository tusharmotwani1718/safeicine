import { z } from "zod";
import { searchMedicines } from "@/lib/medicines/search";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { isSameOrigin } from "@/lib/prescriptions/requests";

const searchInput = z.strictObject({
  name: z.string().trim().min(1).max(500),
  strength: z.string().trim().max(500).nullish(),
  dosageForm: z.string().trim().max(500).nullish(),
});

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return json({ error: "Open Safeicine to search the catalog." }, 403);

  const session = await getPrescriptionSession(true);
  if (!session)
    return json({ error: "Sign in to search the medicine catalog." }, 401);

  const parsed = searchInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json({ error: "Enter a medicine name to search the catalog." }, 400);

  const { candidates, error } = await searchMedicines(
    session.supabase,
    parsed.data,
  );
  if (error)
    return json(
      { error: "Could not search the medicine catalog. Try again." },
      503,
    );
  return json({ candidates });
}
