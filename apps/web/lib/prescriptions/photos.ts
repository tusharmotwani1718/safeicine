export const PRESCRIPTION_BUCKET = "prescription-images";
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

export const PHOTO_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export type PhotoExtension = keyof typeof PHOTO_TYPES;

export function isPhotoExtension(value: unknown): value is PhotoExtension {
  return typeof value === "string" && Object.hasOwn(PHOTO_TYPES, value);
}

const signatures = {
  jpg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  riff: [0x52, 0x49, 0x46, 0x46],
  webp: [0x57, 0x45, 0x42, 0x50],
};

export function identifyPhoto(header: Uint8Array): PhotoExtension | undefined {
  if (header.length < 12) return;

  if (signatures.jpg.every((byte, index) => header[index] === byte))
    return "jpg";
  if (signatures.png.every((byte, index) => header[index] === byte))
    return "png";
  if (
    signatures.riff.every((byte, index) => header[index] === byte) &&
    signatures.webp.every((byte, index) => header[index + 8] === byte)
  ) {
    return "webp";
  }
}

export function isUuid(value: string) {
  return (
    value.length === 36 &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
  );
}

export function photoPath(
  userId: string,
  storageId: string,
  position: number,
  extension: PhotoExtension,
) {
  return `${userId}/${storageId}/${position}.${extension}`;
}
