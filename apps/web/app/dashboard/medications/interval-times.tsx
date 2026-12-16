"use client";

import { useId, useState, type FormEvent } from "react";
import { previewIntervalTimes } from "@/lib/medications/interval-times";

export function IntervalTimes({
  hours,
  medicine,
}: {
  hours: number;
  medicine: string;
}) {
  const id = useId();
  const [input, setInput] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const times =
    input === confirmed ? previewIntervalTimes(confirmed, hours) : [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (previewIntervalTimes(input, hours).length) setConfirmed(input);
  }

  return (
    <div className="mt-2 grid gap-3">
      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-2"
        aria-label={`Start time for ${medicine}`}
      >
        <div className="grid gap-1">
          <label htmlFor={id}>
            Confirmed start time{" "}
            <span lang="hi">/ पुष्टि किया गया शुरू करने का समय</span>
          </label>
          <input
            id={id}
            type="time"
            required
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="w-fit rounded-md border border-input bg-background px-2 py-1.5"
          />
        </div>
        <button
          type="submit"
          disabled={!input}
          className="rounded-md border border-input px-3 py-1.5 font-medium enabled:hover:bg-muted disabled:opacity-50"
        >
          Show times <span lang="hi">/ समय देखें</span>
        </button>
      </form>

      <div aria-live="polite">
        {times.length > 0 && (
          <>
            <p className="font-medium">
              First 24 hours from this time{" "}
              <span lang="hi">/ इस समय से शुरू होने वाले 24 घंटे</span>
            </p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {times.map(({ time, nextDay }) => (
                <li key={time} className="rounded-md bg-muted px-2 py-1">
                  <time dateTime={time}>{time}</time>
                  {nextDay && (
                    <>
                      {" "}
                      next day <span lang="hi">/ अगले दिन</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
