"use client";

import { useState, useTransition } from "react";
import { retryPayment } from "../actions";

export function RetryButton({ reference, label }: { reference: string; label: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string>();

  return (
    <div>
      <button
        type="button"
        className="btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await retryPayment(reference); // redirects on success
            if (res?.message) setMessage(res.message);
          })
        }
      >
        {pending ? "Opening payment…" : label}
      </button>
      {message && <p role="alert" className="mt-3 text-sm text-danger">{message}</p>}
    </div>
  );
}
