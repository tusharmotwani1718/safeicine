"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MIN_PHOTOS,
  PHOTO_TYPES,
} from "@/lib/prescriptions/photos";

const acceptedTypes = Object.values(PHOTO_TYPES).join(",");
const pickerClass =
  "cursor-pointer rounded-lg border border-input px-4 py-2.5 text-sm font-medium hover:bg-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700";

export function UploadForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const batchId = useRef<string | null>(null);
  const submitting = useRef(false);

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selected.length) return;

    if (files.length + selected.length > MAX_PHOTOS) {
      setError("You can add up to 4 photos per upload.");
      return;
    }

    if (
      selected.some((file) => file.size === 0 || file.size > MAX_PHOTO_BYTES)
    ) {
      setError("Choose photos that are 6 MB or smaller and aren’t empty.");
      return;
    }

    batchId.current = null;
    setFiles([...files, ...selected]);
    setError("");
  }

  function removePhoto(index: number) {
    batchId.current = null;
    setFiles(files.filter((_, position) => position !== index));
    setError("");
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || files.length < MIN_PHOTOS) return;

    submitting.current = true;
    setPending(true);
    setError("");

    try {
      batchId.current ??= crypto.randomUUID();
      const body = new FormData();
      body.append("batchId", batchId.current);
      for (const file of files)
        body.append("photos", file, "prescription-photo");

      const response = await fetch("/api/prescriptions", {
        method: "POST",
        body,
      });
      if (response.status === 413) {
        setError(
          "The upload was too large. Choose smaller photos and try again.",
        );
        return;
      }

      const result = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !result.id) {
        setError(result.error ?? "Could not save the upload. Try again.");
        return;
      }

      router.push(`/dashboard/prescriptions/${result.id}`);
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
              disabled={files.length === MAX_PHOTOS}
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
              disabled={files.length === MAX_PHOTOS}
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
            disabled={files.length < MIN_PHOTOS}
            className="rounded-lg bg-teal-800 px-4 py-2.5 font-medium text-white enabled:hover:bg-teal-900 disabled:opacity-50"
          >
            {pending ? "Uploading photos…" : "Save photos"}
          </button>
          <span role="status" className="text-sm text-muted-foreground">
            {files.length} of {MAX_PHOTOS} photos selected
          </span>
        </div>
      </fieldset>
    </form>
  );
}
