"use client";

import { useActionState, useLayoutEffect, useRef, useState } from "react";

import { unlockJournalAction } from "@/app/(en)/journal/unlockAction";
import { useLocale } from "@/components/LocaleProvider";

const ERROR_HOLD_MS = 1500;
const ERROR_FADE_MS = 400;

export function JournalPasswordForm({ nextPath }: { nextPath: string }) {
  const { messages } = useLocale();
  const [state, formAction, pending] = useActionState(unlockJournalAction, null);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorTimersRef = useRef<number[]>([]);
  const [fadingAt, setFadingAt] = useState(0);
  const [clearedAt, setClearedAt] = useState(0);

  const errorAt = state?.error ? state.at : 0;
  const errorPhase =
    !errorAt || clearedAt === errorAt
      ? "idle"
      : fadingAt === errorAt
        ? "fade"
        : "show";

  const clearErrorTimers = () => {
    for (const id of errorTimersRef.current) window.clearTimeout(id);
    errorTimersRef.current = [];
  };

  useLayoutEffect(() => {
    if (!errorAt) return;
    const input = inputRef.current;
    if (input) {
      input.value = "";
      input.focus();
    }
    clearErrorTimers();
    errorTimersRef.current = [
      window.setTimeout(() => setFadingAt(errorAt), ERROR_HOLD_MS),
      window.setTimeout(
        () => setClearedAt(errorAt),
        ERROR_HOLD_MS + ERROR_FADE_MS,
      ),
    ];
    return () => {
      clearErrorTimers();
    };
  }, [errorAt]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center site-gutter-x">
      <form
        action={formAction}
        className="journal-password-form pointer-events-auto relative flex w-[min(100%,16rem)] flex-col items-center text-center"
      >
        <input type="hidden" name="next" value={nextPath} />
        <div className="relative w-full">
          <input
            ref={inputRef}
            id="journal-password"
            name="password"
            type="password"
            aria-label={messages.journal.password}
            aria-invalid={errorPhase !== "idle"}
            data-error={errorPhase === "idle" ? undefined : "1"}
            autoFocus
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            required
            onInput={(event) => {
              if (event.currentTarget.value === "") return;
              clearErrorTimers();
              if (errorAt) setClearedAt(errorAt);
            }}
            className="journal-password-input w-full border-0 border-b border-current bg-transparent p-0 pb-1 text-center leading-none text-foreground outline-none"
          />
          {errorPhase !== "idle" ? (
            <p
              className="journal-password-error"
              data-fade={errorPhase === "fade" ? "out" : undefined}
              role="alert"
            >
              {messages.journal.incorrectPassword}
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="journal-password-submit contact-link leading-none text-foreground disabled:opacity-40"
        >
          {messages.journal.enter}
        </button>
      </form>
    </div>
  );
}
