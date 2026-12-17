"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  isPhotoExtension,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  type PhotoExtension,
} from "@/lib/prescriptions/photos";

const acceptedTypes = Object.values(PHOTO_TYPES).join(",");
const pickerClass =
  "cursor-pointer rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium hover:bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring";

export function UploadForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [uploadedCount, setUploadedCount] = useState(0);
  const draft = useRef<{ id: string; extensions: PhotoExtension[] } | null>(
    null,
  );
  const submitting = useRef(false);

  function discardDraft() {
    const previous = draft.current;
    draft.current = null;
    setUploadedCount(0);
    // A failed final response can still represent a saved batch.
    if (previous && previous.extensions.length < files.length) {
      void fetch(`/api/prescriptions?batchId=${previous.id}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selected.length) return;

    if (
      selected.some((file) => file.size === 0 || file.size > MAX_PHOTO_BYTES)
    ) {
      setError("Choose photos that are 6 MB or smaller and aren’t empty.");
      return;
    }

    discardDraft();
    setFiles([...files, ...selected]);
    setError("");
  }

  function removePhoto(index: number) {
    discardDraft();
    setFiles(files.filter((_, position) => position !== index));
    setError("");
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !files.length) return;

    submitting.current = true;
    setPending(true);
    setError("");

    try {
      const attempt = (draft.current ??= {
        id: crypto.randomUUID(),
        extensions: [],
      });
      for (const [index, file] of files.entries()) {
        if (index < attempt.extensions.length) continue;

        const body = new FormData();
        body.append("batchId", attempt.id);
        body.append("position", String(index + 1));
        body.append("photo", file, "prescription-photo");
        const response = await fetch("/api/prescriptions", {
          method: "PUT",
          body,
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !isPhotoExtension(result?.extension)) {
          const reason =
            response.status === 413
              ? "This photo is too large for the server."
              : (result?.error ?? "Could not upload this photo. Try again.");
          setError(`Photo ${index + 1}: ${reason}`);
          return;
        }

        attempt.extensions.push(result.extension);
        setUploadedCount(attempt.extensions.length);
      }

      const response = await fetch("/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: attempt.id,
          extensions: attempt.extensions,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.id !== attempt.id) {
        setError(result?.error ?? "Could not save the upload. Try again.");
        return;
      }

      router.push(`/dashboard/prescriptions/${attempt.id}`);
      router.refresh();
    } catch {
      setError(
        "Could not finish the upload. Your selection is ready to retry.",
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={upload} aria-busy={pending} className="grid gap-4">
      <fieldset disabled={pending} className="grid gap-4">
        <legend className="sr-only">Prescription photos</legend>
        <div className="flex flex-wrap gap-2">
          <label className={pickerClass}>
            Choose photos
            <input
              type="file"
              multiple
              accept={acceptedTypes}
              onChange={addFiles}
              className="sr-only"
            />
          </label>
          <label className={pickerClass}>
            Take a photo
            <input
              type="file"
              accept={acceptedTypes}
              capture="environment"
              onChange={addFiles}
              className="sr-only"
            />
          </label>
        </div>

        {files.length > 0 && (
          <ol className="divide-y rounded-lg border border-input px-3">
            {files.map((file, index) => (
              <li
                key={index}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  aria-label={`Remove photo ${index + 1}: ${file.name}`}
                  className="shrink-0 rounded-md px-2 py-1 font-medium text-teal-800 hover:bg-muted"
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            disabled={!files.length}
            className="rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground enabled:hover:opacity-85 disabled:opacity-50"
          >
            {pending
              ? uploadedCount === files.length
                ? "Saving upload…"
                : "Uploading photos…"
              : "Save photos"}
          </button>
          <span role="status" className="text-sm text-muted-foreground">
            {pending
              ? `${uploadedCount} of ${files.length} uploaded`
              : `${files.length} ${files.length === 1 ? "photo" : "photos"} selected`}
          </span>
        </div>
      </fieldset>
    </form>
  );
}
