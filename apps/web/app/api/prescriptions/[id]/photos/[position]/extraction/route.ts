import { getBatch, getPrescriptionSession } from "@/lib/prescriptions/batches";
import { reviewSchema } from "@/lib/prescriptions/extraction-schema";
import { APIError } from "openai";
import {
  claimExtraction,
  finishExtraction,
  getExtraction,
  savePrescriptionReview,
} from "@/lib/prescriptions/extractions";
import { extractPrescription } from "@/lib/prescriptions/openai-extraction";
import {
  isUuid,
  PHOTO_TYPES,
  photoPath,
  PRESCRIPTION_BUCKET,
} from "@/lib/prescriptions/photos";
import { isSameOrigin } from "@/lib/prescriptions/requests";
import { resolveVerification } from "@/lib/prescriptions/resolve-verification";
import { verificationSchema } from "@/lib/prescriptions/verification";

export const maxDuration = 90;
type RouteContext = { params: Promise<{ id: string; position: string }> };

function json(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function getOwnedPhoto(request: Request, { params }: RouteContext) {
  if (!isSameOrigin(request))
    return json({ error: "Open Safeicine to review this photo." }, 403);

  const { id, position } = await params;
  const number = Number(position);
  if (
    !isUuid(id) ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    String(number) !== position
  ) {
    return json({ error: "Prescription photo not found." }, 404);
  }

  const session = await getPrescriptionSession(true);
  if (!session) return json({ error: "Sign in to access this photo." }, 401);

  const { data: batch, error } = await getBatch(
    session.supabase,
    session.userId,
    id,
  );
  if (error)
    return json({ error: "Could not load this prescription. Try again." }, 503);

  const extension = batch?.photo_extensions[number - 1];
  if (!batch || !extension)
    return json({ error: "Prescription photo not found." }, 404);

  return {
    ...session,
    key: { userId: session.userId, batchId: id, position: number },
    storageId: batch.storage_id,
    extension,
  };
}

export async function POST(request: Request, context: RouteContext) {
  const photo = await getOwnedPhoto(request, context);
  if (photo instanceof Response) return photo;

  const { supabase, key, extension, storageId, userId } = photo;
  const existing = await getExtraction(supabase, key);
  if (existing.error)
    return json({ error: "Could not load extraction status. Try again." }, 503);
  if (existing.data?.status === "complete")
    return json({ extraction: existing.data });

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey)
    return json(
      {
        error:
          "Extraction is unavailable. Add the OpenAI API key on the server.",
      },
      503,
    );

  const claim = await claimExtraction(supabase, key, existing.data);
  if (claim?.error && claim.error.code !== "23505") {
    return json({ error: "Could not start extraction. Try again." }, 503);
  }
  if (!claim?.data) {
    return json(
      { error: "This photo is already being processed. Try again shortly." },
      409,
    );
  }

  const attempt = claim.data.attempt_id;
  let providerStatus: number | undefined;
  try {
    const image = await supabase.storage
      .from(PRESCRIPTION_BUCKET)
      .download(photoPath(userId, storageId, key.position, extension));
    if (image.error) throw new Error("Could not load photo");

    const result = await extractPrescription(
      apiKey,
      image.data,
      PHOTO_TYPES[extension],
    );
    if (result) {
      const saved = await finishExtraction(supabase, key, attempt, result);
      if (saved.data) return json({ extraction: saved.data });
      return json(
        { error: "Could not confirm the saved result. Try again shortly." },
        503,
      );
    }
  } catch (error) {
    // Provider errors may contain request data. Keep that data out of application logs.
    if (error instanceof APIError) providerStatus = error.status;
  }

  await finishExtraction(supabase, key, attempt, null);
  if (
    providerStatus === 401 ||
    providerStatus === 403 ||
    providerStatus === 404
  ) {
    return json(
      {
        error:
          "OpenAI rejected the API key or model. Check the server configuration.",
      },
      503,
    );
  }
  if (providerStatus === 429) {
    return json(
      {
        error:
          "OpenAI’s usage limit was reached. Check your quota or try again shortly.",
      },
      429,
    );
  }
  return json(
    {
      error:
        "Could not extract this photo. Try again or upload a clearer photo.",
    },
    502,
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  const photo = await getOwnedPhoto(request, context);
  if (photo instanceof Response) return photo;

  const existing = await getExtraction(photo.supabase, photo.key);
  if (existing.error)
    return json({ error: "Could not load this extraction. Try again." }, 503);
  if (!existing.data?.result)
    return json({ error: "Extract this photo before reviewing it." }, 409);

  const body = await request.json().catch(() => null);
  const review = reviewSchema.safeParse(body?.review);
  if (
    !review.success ||
    review.data.medicines.length !== existing.data.result.medicines.length
  ) {
    return json(
      {
        error: "Check your edits. Each field can contain up to 500 characters.",
      },
      400,
    );
  }

  if (body.reviewedAt !== existing.data.reviewed_at) {
    return json(
      {
        error: "This review changed in another window. Refresh and try again.",
      },
      409,
    );
  }

  const previous = existing.data.verification ?? [];
  const submitted = verificationSchema.optional().safeParse(body.verification);
  if (
    !submitted.success ||
    (submitted.data && submitted.data.length !== review.data.medicines.length)
  ) {
    return json(
      { error: "Check the verification choices and try again." },
      400,
    );
  }

  const verification = await resolveVerification(
    photo.supabase,
    existing.data.result,
    review.data,
    submitted.data ?? previous,
    previous,
  );
  if ("error" in verification) {
    return json({ error: verification.error }, verification.status);
  }

  const saved = await savePrescriptionReview(
    photo.supabase,
    photo.key,
    review.data,
    verification.verified,
    existing.data.reviewed_at,
  );
  if (saved.error)
    return json({ error: "Could not save your review. Try again." }, 503);
  if (!saved.data)
    return json(
      {
        error: "This review changed in another window. Refresh and try again.",
      },
      409,
    );
  return json({ extraction: saved.data });
}
