import { saveProfileRequest } from "@/lib/profile/schema";
import { savePatientProfile } from "@/lib/profile/store";
import { getPrescriptionSession } from "@/lib/prescriptions/batches";
import { isSameOrigin } from "@/lib/prescriptions/requests";

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return json({ error: "Open Safeicine to update your profile." }, 403);
  }
  const session = await getPrescriptionSession(true);
  if (!session) return json({ error: "Sign in to update your profile." }, 401);

  const parsed = saveProfileRequest.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return json(
      { error: "Check the entered profile details and try again." },
      400,
    );
  }

  const { version, values } = parsed.data;
  try {
    const saved = await savePatientProfile(
      session.supabase,
      session.userId,
      version,
      values,
    );
    if (saved.error?.code === "23505" || (!saved.error && !saved.data)) {
      return json(
        {
          error:
            "Your profile changed in another tab. Refresh to see the saved details.",
        },
        409,
      );
    }
    if (saved.error || !saved.data) {
      return json({ error: "Could not save your profile. Try again." }, 503);
    }
    return json({ profile: saved.data }, version ? 200 : 201);
  } catch {
    return json({ error: "Could not save your profile. Try again." }, 503);
  }
}
