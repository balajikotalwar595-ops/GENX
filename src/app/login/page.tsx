"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import BrandLogo from "@/components/dashboard/BrandLogo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { auth, googleProvider } from "@/lib/firebase";

type AuthMode = "login" | "signup";
type UserRole = "citizen" | "officer";

/**
 * Validates internal post-login redirect paths and blocks protocol-relative (`//`),
 * backslash-normalized (`/\evil.com`), encoded-backslash, and cross-origin open redirects.
 */
export function sanitizeNextPath(rawNext: string | null | undefined): string | null {
  if (!rawNext || typeof rawNext !== "string") return null;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || /%5c/i.test(trimmed)) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const base = "http://nextciv.internal";
    const parsed = new URL(trimmed, base);
    if (parsed.origin !== base) return null;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return null;
    if (parsed.pathname.includes("\\")) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

function getFirebaseErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try logging in.";
      case "auth/weak-password":
        return "Password should be at least 6 characters.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Google sign-in was cancelled.";
      case "auth/popup-blocked":
        return "Popup was blocked by your browser. Please allow popups and try again.";
      case "auth/unauthorized-domain":
        return "This domain is not authorized in Firebase Auth settings.";
      case "auth/operation-not-allowed":
        return "This sign-in method is not enabled in Firebase Console.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      default:
        return "Authentication failed. Please try again.";
    }
  }
  return "Something went wrong. Please try again.";
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading, syncServerSession, logout } = useAuth();
  const [role, setRole] = useState<UserRole>("citizen");
  const [nextPath, setNextPath] = useState<string | null>(null);
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [googleLoading, setGoogleLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === "signup";
  const busy = submitting || googleLoading;
  const targetRoute = role === "officer" ? "/officer" : (nextPath || "/");

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const safeNext = sanitizeNextPath(params.get("next"));
      if (safeNext) {
        setNextPath(safeNext);
      }
      const from = params.get("from");
      if (from === "officer" || from === "citizen") {
        setRole(from);
        localStorage.setItem("nextciv-role", from);
        return;
      }
      const saved = localStorage.getItem("nextciv-role");
      if (saved === "officer" || saved === "citizen") {
        setRole(saved);
      }
    } catch {
      // ignore URL/storage errors
    }
  }, []);

  const redirectToPortal = async (signedInUser?: typeof user): Promise<void> => {
    if (signedInUser) {
      const serverRole = await syncServerSession(signedInUser);
      if (role === "officer" && serverRole !== "OFFICER") {
        setError(
          "Your account is signed in, but is not on the server-side officer allowlist (OFFICER_ALLOWED_EMAILS) or your email is unverified.",
        );
        return;
      }
    }
    try {
      localStorage.setItem("nextciv-role", role);
    } catch {
      // ignore storage errors
    }
    router.push(targetRoute);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let signedInUser;
      if (isSignup) {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(credential.user, { displayName: name.trim() });
        }
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user).catch(() => {});
        }
        signedInUser = credential.user;
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        signedInUser = credential.user;
      }
      await redirectToPortal(signedInUser);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async (): Promise<void> => {
    setError(null);
    setGoogleLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await redirectToPortal(credential.user);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    setError(null);
    setSubmitting(true);
    try {
      await logout();
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const initial = (user?.displayName || user?.email || "U").trim().charAt(0).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-app-bg text-fg">
      {/* Minimal top bar */}
      <header className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href={targetRoute}
          className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-fg-secondary transition-colors hover:bg-surface-elevated hover:text-fg"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>
        <ThemeToggle />
      </header>

      {/* Centered auth card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-card sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo subtitle={false} />
          </div>

          {authLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-fg-muted">
              <LoaderCircle className="h-6 w-6 animate-spin text-brand-600" aria-hidden="true" />
              <p className="text-sm">Checking session...</p>
            </div>
          ) : user ? (
            <div className="mt-6 space-y-5 text-center">
              <div className="flex flex-col items-center gap-3">
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? "User avatar"}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full border border-border-subtle object-cover"
                  />
                ) : (
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-xl font-bold text-white">
                    {initial}
                  </span>
                )}
                <div>
                  <h1 className="text-lg font-bold text-fg">{user.displayName || "Signed in"}</h1>
                  <p className="text-sm text-fg-muted">{user.email}</p>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                >
                  {error}
                </p>
              )}

              <div className="space-y-2.5">
                <Link
                  href={targetRoute}
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  Go to Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={submitting}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface text-sm font-medium text-danger-text transition-colors hover:border-danger-ring hover:bg-danger-soft disabled:opacity-60"
                >
                  {submitting ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  )}
                  Logout
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 text-center">
                <h1 className="text-xl font-bold tracking-tight text-fg">
                  {isSignup ? "Create your account" : "Sign in to NEXTCIV"}
                </h1>
                <p className="mt-1 text-sm text-fg-muted">
                  {isSignup
                    ? "Sign up to submit and track community grievances."
                    : "Welcome back. Enter your details to continue."}
                </p>
              </div>

              {/* Role selector: Citizen / Officer */}
              <div className="mt-5">
                <p className="mb-1.5 text-xs font-medium text-fg-secondary">Continue as</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRole("citizen")}
                    aria-pressed={role === "citizen"}
                    className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors ${
                      role === "citizen"
                        ? "border-brand-600 bg-accent-soft text-accent-text"
                        : "border-border-subtle bg-surface text-fg-secondary hover:border-border-strong hover:bg-surface-elevated hover:text-fg"
                    }`}
                  >
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                    Citizen
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRole("officer")}
                    aria-pressed={role === "officer"}
                    className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors ${
                      role === "officer"
                        ? "border-brand-600 bg-accent-soft text-accent-text"
                        : "border-border-subtle bg-surface text-fg-secondary hover:border-border-strong hover:bg-surface-elevated hover:text-fg"
                    }`}
                  >
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                    Officer
                  </button>
                </div>
              </div>

              {/* Login / Sign Up toggle */}
              <div className="mt-4 grid grid-cols-2 rounded-xl bg-surface-elevated p-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    !isSignup ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    isSignup ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {/* Google button */}
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleClick}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border-subtle bg-surface text-sm font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-elevated disabled:opacity-60"
              >
                {googleLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <GoogleIcon />
                )}
                {isSignup ? "Sign up with Google" : "Continue with Google"}
              </button>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
                <span className="text-xs font-medium uppercase tracking-wider text-fg-muted">
                  or
                </span>
                <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
              </div>

              {/* Email / Password form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {isSignup && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-fg-secondary"
                    >
                      Full Name
                    </label>
                    <div className="relative mt-1.5">
                      <UserRound
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        maxLength={120}
                        autoComplete="name"
                        disabled={busy}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your full name"
                        className="h-11 w-full rounded-xl border border-border-subtle bg-surface-elevated pl-10 pr-3 text-sm text-fg placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-fg-secondary"
                  >
                    Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      disabled={busy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-11 w-full rounded-xl border border-border-subtle bg-surface-elevated pl-10 pr-3 text-sm text-fg placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-fg-secondary"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      disabled={busy}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-11 w-full rounded-xl border border-border-subtle bg-surface-elevated pl-10 pr-10 text-sm text-fg placeholder:text-fg-muted focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-fg-muted hover:text-fg"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60"
                >
                  {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {isSignup ? "Create Account" : "Sign In"}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-fg-muted">
                By continuing, you agree to NEXTCIV&apos;s{" "}
                <Link href="/privacy" className="font-medium text-accent-text hover:underline">
                  Privacy &amp; Policy
                </Link>
                .
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
