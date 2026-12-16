import { getBatch, getPrescriptionSession } from "@/lib/prescriptions/batches";
import {
  isUuid,
  MAX_PHOTOS,
  PHOTO_TYPES,
  photoPath,
  PRESCRIPTION_BUCKET,
} from "@/lib/prescriptions/photos";

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; position: string }> },
) {
  const { id, position } = await params;
  const photoNumber = Number(position);
  if (
    !isUuid(id) ||
    String(photoNumber) !== position ||
    !Number.isInteger(photoNumber) ||
    photoNumber < 1 ||
    photoNumber > MAX_PHOTOS
  ) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }

  const session = await getPrescriptionSession(true);
  if (!session)
    return new Response(null, { status: 401, headers: privateHeaders });

  const { supabase, userId } = session;
  const { data: batch, error } = await getBatch(supabase, userId, id);
  if (error)
    return new Response(null, { status: 503, headers: privateHeaders });

  const extension = batch?.photo_extensions[photoNumber - 1];
  if (!batch || !extension) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }

  const image = await supabase.storage
    .from(PRESCRIPTION_BUCKET)
    .download(photoPath(userId, batch.storage_id, photoNumber, extension))
    .asStream();

  if (image.error)
    return new Response(null, { status: 502, headers: privateHeaders });

  return new Response(image.data, {
    headers: {
      ...privateHeaders,
      "Content-Type": PHOTO_TYPES[extension],
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
