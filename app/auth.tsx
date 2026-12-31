"use client";
import { useState, useEffect } from "react";
import { Eye, EyeOff, ArrowRight, CheckCircle2 } from "lucide-react";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { createCompany } from "./spark";
import { firebase } from "./firebase";
import { previewLogin } from "./preview";
import { Logo } from "./logo";
export default function Access({ register = false }: { register?: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [show, reveal] = useState(false),
    [busy, lock] = useState(false),
    [message, say] = useState(""),
    [retry, pending] = useState(false),
    [reset, forgot] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const val = (k: string) => String(fields.get(k) || "").trim();
    const owner = val("owner"),
      name = val("company") || "My company",
      email = val("email"),
      password = String(fields.get("password") || "");
    lock(true);
    say("");
    let created = retry;
    try {
      if (register && (!owner || !name))
        throw Error("Enter your name and company name.");
      if (firebase) {
        const auth = getAuth(firebase);
        if (reset) {
          await sendPasswordResetEmail(auth, email);
          say("If you have an account, check your inbox for a reset link.");
          return;
        }
        if (register) {
          if (!retry) {
            await createUserWithEmailAndPassword(auth, email, password);
            created = true;
            pending(true);
          }
          await createCompany(firebase, name, owner);
        } else await signInWithEmailAndPassword(auth, email, password);
      } else await previewLogin(email, password, owner, name);
      location.assign("/workspace");
    } catch (err) {
      const code = (err as { code?: string }).code;
      say(
        created
          ? "Your account exists. Retry company setup or log in to finish later."
          : code === "auth/email-already-in-use"
            ? "This email is already registered. Log in instead."
            : code === "auth/invalid-credential"
              ? "Check your email and password."
              : code === "auth/weak-password"
                ? "Choose a stronger password."
                : code
                  ? "Unable to connect. Check your details and try again."
                  : String(err).replace("Error: ", ""),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="public access">
      <div className="authBrand">
        <Logo />
      </div>
      <div className="gate">
        <div className="promise">
          <div className="overline">FOLIO FOR BUSINESS</div>
          <h2>
            Keep your books
            <br />
            in <em>good order.</em>
          </h2>
          {[
            "Create and share GST invoices",
            "Record bills and track payments",
            "Manage items and stock adjustments",
          ].map((s) => (
            <div className="perk" key={s}>
              <CheckCircle2 />
              {s}
            </div>
          ))}
        </div>
        <form method="post" onSubmit={submit}>
          <h1>
            {register
              ? "Start your free trial"
              : reset
                ? "Reset password"
                : "Welcome back"}
          </h1>
          <p>
            {register
              ? "Try Folio for 14 days. Add company details after registration."
              : reset
                ? "Enter your account email to get a reset link."
                : "Log in to your Folio workspace."}
          </p>
          {!firebase && (
            <div className="notice">
              Browser-only preview. Use a test email, a disposable password and
              sample data. Accounts are stored on this device.
            </div>
          )}
          {register && (
            <>
              <label>
                Full name
                <input
                  name="owner"
                  autoComplete="name"
                  required
                  maxLength={100}
                  placeholder="Your name"
                />
              </label>
              <label>
                Company name (optional)
                <input
                  name="company"
                  autoComplete="organization"
                  maxLength={100}
                  placeholder="Your business name"
                />
              </label>
            </>
          )}
          <label>
            Work email
            <input
              type="email"
              name="email"
              autoComplete="email"
              readOnly={retry}
              required
              placeholder="you@company.com"
            />
          </label>
          {!reset && !retry && (
            <label>
              Password
              <div className="secret">
                <input
                  name="password"
                  type={show ? "text" : "password"}
                  minLength={register ? 8 : 6}
                  required
                  autoComplete={register ? "new-password" : "current-password"}
                  placeholder={
                    register ? "At least 8 characters" : "Enter your password"
                  }
                />
                <button
                  aria-label={show ? "Hide password" : "Show password"}
                  type="button"
                  onClick={() => reveal(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
          )}
          {message && <div role="alert">{message}</div>}
          <button disabled={!ready || busy} className="cta">
            {busy
              ? "Please wait…"
              : retry
                ? "Retry company setup"
                : register
                  ? "Create account"
                  : reset
                    ? "Send reset link"
                    : "Log in"}
            <ArrowRight />
          </button>
          {!register && firebase && (
            <button
              type="button"
              onClick={() => {
                forgot(!reset);
                say("");
              }}
            >
              {reset ? "Back to login" : "Forgot password?"}
            </button>
          )}
          <div className="switch">
            {register ? "Already have an account?" : "New to Folio?"}{" "}
            <a href={register ? "/login" : "/register"}>
              {register ? "Log in" : "Create account"}
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
