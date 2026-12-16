import {
  getBatch,
  getPrescriptionSession,
  saveBatch,
} from "@/lib/prescriptions/batches";
import {
  identifyPhoto,
  isUuid,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MAX_UPLOAD_BYTES,
  MIN_PHOTOS,
  PHOTO_TYPES,
  photoPath,
  PRESCRIPTION_BUCKET,
} from "@/lib/prescriptions/photos";

function failure(error: string, status: number) {
  return Response.json({ error }, { status });
}

async function readUpload(request: Request) {
  let bytes = 0;
  const body = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_UPLOAD_BYTES)
          throw new RangeError("Upload is too large");
        controller.enqueue(chunk);
      },
    }),
  );

  return new Response(body, { headers: request.headers }).formData();
}

export async function POST(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  const sameOrigin = fetchSite
    ? fetchSite === "same-origin"
    : request.headers.get("origin") === new URL(request.url).origin;
  if (!sameOrigin) {
    return failure("Open Safeicine to upload prescription photos.", 403);
  }

  const session = await getPrescriptionSession(true);
  if (!session) return failure("Sign in to upload your prescriptions.", 401);

  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) {
    return failure("Submit prescription photos as a file upload.", 415);
  }

  if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES) {
    return failure("Each photo must be 6 MB or smaller.", 413);
  }

  let formData: FormData;
  try {
    formData = await readUpload(request);
  } catch (error) {
    return error instanceof RangeError
      ? failure("Each photo must be 6 MB or smaller.", 413)
      : failure(
          "Could not read the upload. Select the photos and try again.",
          400,
        );
  }

  const id = formData.get("batchId");
  if (typeof id !== "string" || !isUuid(id)) {
    return failure("Start a new upload and try again.", 400);
  }

  const entries = formData.getAll("photos");
  if (entries.length < MIN_PHOTOS || entries.length > MAX_PHOTOS) {
    return failure("Select 2–4 prescription photos.", 400);
  }

  const photos = [];
  for (const [index, file] of entries.entries()) {
    if (!(file instanceof File) || file.size === 0) {
      return failure(`Photo ${index + 1} is empty. Choose another photo.`, 400);
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return failure(`Photo ${index + 1} is over 6 MB.`, 413);
    }

    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const extension = identifyPhoto(header);
    if (!extension) {
      return failure(
        `Photo ${index + 1} must be a JPEG, PNG, or WebP image.`,
        415,
      );
    }

    photos.push({ file, extension });
  }

  const { supabase, userId } = session;
  const existing = await getBatch(supabase, userId, id);
  if (existing.error)
    return failure("Could not check saved uploads. Try again.", 503);
  if (existing.data) return Response.json({ id });

  const storage = supabase.storage.from(PRESCRIPTION_BUCKET);
  const storageId = crypto.randomUUID();
  const storedPhotos = photos.map(({ file, extension }, index) => ({
    path: photoPath(userId, storageId, index + 1, extension),
    blob: file.slice(0, file.size, PHOTO_TYPES[extension]),
  }));
  const paths = storedPhotos.map(({ path }) => path);

  const uploads = await Promise.allSettled(
    storedPhotos.map(({ path, blob }) =>
      storage.upload(path, blob, {
        cacheControl: "0",
        upsert: false,
      }),
    ),
  );

  if (
    uploads.some((upload) => upload.status === "rejected" || upload.value.error)
  ) {
    await storage.remove(paths);
    return failure(
      "Could not save all photos. Your selection is ready to retry.",
      502,
    );
  }

  const saved = await saveBatch(
    supabase,
    id,
    storageId,
    photos.map(({ extension }) => extension),
  );
  if (!saved.error) return Response.json({ id }, { status: 201 });

  // A retry may already have saved this batch. A lost database response may
  // also hide a successful commit, so only delete files known to be unreferenced.
  const committed = await getBatch(supabase, userId, id);
  if (committed.data) {
    if (committed.data.storage_id !== storageId) await storage.remove(paths);
    return Response.json({ id });
  }
  if (!committed.error && /^23/.test(saved.error.code))
    await storage.remove(paths);

  return failure(
    "Could not confirm the upload. Try again to save or reopen it.",
    502,
  );
}
