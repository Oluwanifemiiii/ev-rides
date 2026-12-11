"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { ActionState } from "../actions";

type Action = (state: ActionState, fd: FormData) => Promise<ActionState>;

/**
 * A form bound to an admin server action, with pending state and an inline
 * success/error message. `resetOnSuccess` clears inputs after a save.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  confirm,
  quiet,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  /** Ask the browser to confirm before submitting. */
  confirm?: string;
  /** Only show errors (for compact controls where the page change speaks for itself). */
  quiet?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      aria-busy={pending}
      onSubmit={(e) => {
        // Submit manually: React's built-in form actions reset every field
        // afterwards, which would show stale values next to fresh data.
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state?.message && !(quiet && state.ok) && (
        <p role={state.ok ? "status" : "alert"} className={`mt-2 text-sm ${state.ok ? "text-brand" : "text-danger"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

export function SubmitButton({ children, className = "btn-primary" }: { children: React.ReactNode; className?: string }) {
  return <button className={className}>{children}</button>;
}

/** Copies text (e.g. a ticket link) produced on demand by a server action. */
export function CopyLinkButton({ getLink, label = "Copy ticket link" }: { getLink: () => Promise<string>; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost"
      onClick={async () => {
        const link = await getLink();
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" className="btn-ghost print:hidden" onClick={() => window.print()}>
      {label}
    </button>
  );
}
