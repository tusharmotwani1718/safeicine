import { Buffer } from "node:buffer";
import {
  getBatch,
  getPrescriptionSession,
  saveBatch,
} from "@/lib/prescriptions/batches";
import {
  identifyPhoto,
  isPhotoExtension,
  isUuid,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  photoPath,
  PRESCRIPTION_BUCKET,
} from "@/lib/prescriptions/photos";

const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 64 * 1024;

function failure(error: string, status: number) {
  return Response.json({ error }, { status });
}

async function authorize(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  const sameOrigin = fetchSite
    ? fetchSite === "same-origin"
    : request.headers.get("origin") === new URL(request.url).origin;

  if (!sameOrigin) {
    return failure("Open Safeicine to upload prescription photos.", 403);
  }

  return (
    (await getPrescriptionSession(true)) ??
    failure("Sign in to upload your prescriptions.", 401)
  );
}

function limitedBody(request: Request) {
  let bytes = 0;
  const headers = { "Content-Type": request.headers.get("content-type") ?? "" };
  const body = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_REQUEST_BYTES)
          throw new RangeError("Upload is too large");
        controller.enqueue(chunk);
      },
    }),
  );

  return new Response(body, { headers });
}

export async function PUT(request: Request) {
  const session = await authorize(request);
  if (session instanceof Response) return session;

  if (
    !request.headers.get("content-type")?.startsWith("multipart/form-data;")
  ) {
    return failure("Submit a prescription photo as a file upload.", 415);
  }

  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    return failure("Each photo must be 6 MB or smaller.", 413);
  }

  let form: FormData;
  try {
    form = await limitedBody(request).formData();
  } catch (error) {
    return error instanceof RangeError
      ? failure("Each photo must be 6 MB or smaller.", 413)
      : failure("Could not read the photo. Try again.", 400);
  }

  const id = form.get("batchId");
  const position = form.get("position");
  if (
    typeof id !== "string" ||
    !isUuid(id) ||
    typeof position !== "string" ||
    !/^[1-9][0-9]*$/.test(position) ||
    !Number.isSafeInteger(Number(position))
  ) {
    return failure("Start a new upload and try again.", 400);
  }

  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return failure("The photo is empty. Choose another photo.", 400);
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return failure("Each photo must be 6 MB or smaller.", 413);
  }

  const extension = identifyPhoto(
    new Uint8Array(await file.slice(0, 12).arrayBuffer()),
  );
  if (!extension) return failure("Choose a JPEG, PNG, or WebP image.", 415);

  const storage = session.supabase.storage.from(PRESCRIPTION_BUCKET);
  const path = photoPath(session.userId, id, Number(position), extension);
  const blob = file.slice(0, file.size, PHOTO_TYPES[extension]);
  const uploaded = await storage.upload(path, blob, {
    cacheControl: "0",
    upsert: false,
  });

  if (uploaded.error) {
    // The previous request may have saved the photo before its response was lost.
    const existing = await storage.download(path);
    if (
      !existing.data ||
      existing.data.size !== file.size ||
      !Buffer.from(await existing.data.arrayBuffer()).equals(
        Buffer.from(await file.arrayBuffer()),
      )
    ) {
      return failure(
        "Could not save this photo. Your selection is ready to retry.",
        502,
      );
    }
  }

  return Response.json({ extension });
}

export async function POST(request: Request) {
  const session = await authorize(request);
  if (session instanceof Response) return session;

  let manifest: unknown;
  try {
    manifest = await limitedBody(request).json();
  } catch {
    return failure("Could not read the upload details. Try again.", 400);
  }
  if (!manifest || typeof manifest !== "object") {
    return failure("Start a new upload and try again.", 400);
  }

  const { batchId, extensions } = manifest as {
    batchId?: unknown;
    extensions?: unknown;
  };
  if (
    typeof batchId !== "string" ||
    !isUuid(batchId) ||
    !Array.isArray(extensions) ||
    extensions.length === 0 ||
    !extensions.every(isPhotoExtension)
  ) {
    return failure("Add at least one prescription photo before saving.", 400);
  }

  const { supabase, userId } = session;
  const existing = await getBatch(supabase, userId, batchId);
  if (existing.error)
    return failure("Could not check saved uploads. Try again.", 503);
  if (existing.data) return Response.json({ id: batchId });

  const saved = await saveBatch(supabase, batchId, batchId, extensions);
  if (!saved.error) return Response.json({ id: batchId }, { status: 201 });

  // Keep staged files if the database response was lost so finalization can be retried.
  const committed = await getBatch(supabase, userId, batchId);
  if (committed.data) return Response.json({ id: batchId });

  return failure(
    "Could not confirm the upload. Try again to save or reopen it.",
    502,
  );
}

export async function DELETE(request: Request) {
  const session = await authorize(request);
  if (session instanceof Response) return session;

  const id = new URL(request.url).searchParams.get("batchId");
  if (!id || !isUuid(id)) return failure("Invalid upload ID.", 400);

  const { supabase, userId } = session;
  const existing = await getBatch(supabase, userId, id);
  if (existing.error) return failure("Could not check saved uploads.", 503);
  if (existing.data) return new Response(null, { status: 204 });

  const storage = supabase.storage.from(PRESCRIPTION_BUCKET);
  const folder = `${userId}/${id}`;
  for (;;) {
    const { data: files, error } = await storage.list(folder, { limit: 100 });
    if (error) return failure("Could not clear the previous selection.", 502);
    if (files.length === 0) return new Response(null, { status: 204 });

    const removed = await storage.remove(
      files.map(({ name }) => `${folder}/${name}`),
    );
    if (removed.error || removed.data.length === 0) {
      return failure("Could not clear the previous selection.", 502);
    }
  }
}
