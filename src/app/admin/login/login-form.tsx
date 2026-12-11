"use client";

import { useState, useTransition } from "react";
import { checkCode, sendCode } from "./actions";

export function LoginForm() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const submitEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = await sendCode(email);
      if (res.ok) setStep("code");
      else setError(res.message);
    });
  };

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const res = await checkCode(email, code); // redirects on success
      if (res?.message) setError(res.message);
    });
  };

  return (
    <div className="card p-6">
      <h1 className="text-xl">Staff sign in</h1>
      {step === "email" ? (
        <form onSubmit={submitEmail} className="mt-5 space-y-4">
          <label className="block">
            <span className="label">Work email</span>
            <input type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : "Email me a code"}</button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="mt-5 space-y-4">
          <p className="text-sm text-muted">
            If <strong className="text-ink">{email}</strong> has staff access, we’ve sent it a 6-digit code.
          </p>
          <label className="block">
            <span className="label">Code</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              className="field tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              required
              autoFocus
            />
          </label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button className="btn-primary w-full" disabled={pending || code.length !== 6}>{pending ? "Checking…" : "Sign in"}</button>
          <button type="button" className="w-full text-sm font-semibold text-brand" onClick={() => { setStep("email"); setCode(""); setError(undefined); }}>
            Use a different email
          </button>
        </form>
      )}
    </div>
  );
}
