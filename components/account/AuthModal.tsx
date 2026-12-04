"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { useAuth } from "@/context/AuthContext";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: "signin" | "register";
}

const UNDERLINE_INPUT_CLASSES = cn(
  "w-full bg-transparent border-0 border-b border-neutral-300 focus:border-black rounded-none px-0.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition-colors",
  "[&:-webkit-autofill]:[-webkit-text-fill-color:#111111] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#f4f4f4_inset]"
);

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultTab = "signin",
}) => {
  const { user, googleEnabled, authBanner, clearAuthBanner, setAuthenticatedUser, signOut } = useAuth();
  const [tab, setTab] = useState<"signin" | "register">(defaultTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab, isOpen]);

  useEffect(() => {
    if (isOpen && authBanner) {
      if (authBanner.type === "error") {
        setErrorMessage(authBanner.message);
      } else {
        setSuccessMessage(authBanner.message);
      }
      clearAuthBanner();
    }
  }, [isOpen, authBanner, clearAuthBanner]);

  const resetMessages = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setShowForgotHelp(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsSubmitting(true);

    try {
      const endpoint = tab === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        tab === "register"
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data?.success || !data?.user) {
        setErrorMessage(data?.error || "Authentication failed. Please try again.");
        setIsSubmitting(false);
        return;
      }

      setAuthenticatedUser(data.user);
      setSuccessMessage(
        tab === "register"
          ? `Welcome to LIGHTINMOTION, ${data.user.name}! Your account is ready.`
          : `Welcome back, ${data.user.name}!`
      );
      setPassword("");
      setTimeout(() => {
        setSuccessMessage(null);
        onClose();
      }, 900);
    } catch {
      setErrorMessage("Network error. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    resetMessages();
    const nextPath =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/";
    window.location.href = `/api/auth/google?next=${encodeURIComponent(nextPath)}`;
  };

  const handleSignOut = async () => {
    setIsSubmitting(true);
    await signOut();
    setIsSubmitting(false);
    setSuccessMessage("Signed out safely.");
    setTimeout(() => {
      setSuccessMessage(null);
      onClose();
    }, 600);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={user ? "Your Account" : tab === "signin" ? "Welcome Back" : "Create Account"}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 font-sans"
    >
      {/* Ambient Backdrop matching minimalist glass card theme */}
      <div
        className="fixed inset-0 bg-neutral-900/45 backdrop-blur-md transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Decorative Geometric Ambient 3D Blocks behind the Frosted Glass Card */}
      <div className="relative w-full max-w-[420px] z-10 animate-in fade-in zoom-in-95 duration-200">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-5 -left-5 w-16 h-16 rounded-2xl bg-gradient-to-br from-neutral-800 to-black rotate-12 shadow-xl opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-4 -left-4 w-14 h-14 rounded-2xl bg-gradient-to-tr from-neutral-900 to-neutral-700 -rotate-12 shadow-xl opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 -right-4 w-12 h-12 rounded-xl bg-gradient-to-bl from-neutral-900 to-neutral-600 rotate-[24deg] shadow-lg opacity-85"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-5 right-6 w-20 h-14 rounded-2xl bg-neutral-900/25 blur-lg"
        />

        {/* Light Frosted Glass Card Surface matching reference */}
        <div className="relative bg-[#f4f4f4]/95 backdrop-blur-2xl border border-white/80 rounded-[28px] shadow-[0_24px_70px_rgba(0,0,0,0.22)] px-7 sm:px-9 py-8 text-neutral-900 overflow-hidden">
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-5 right-5 w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/10 text-neutral-600 hover:text-black flex items-center justify-center text-sm font-semibold transition-colors cursor-pointer"
          >
            ✕
          </button>

          {user ? (
            <div className="space-y-6 pt-1">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-neutral-950">
                  Welcome Back, {user.name.split(" ")[0]}!
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  Your LIGHTINMOTION account is signed in.
                </p>
              </div>

              <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/80 border border-black/8 shadow-2xs">
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="w-12 h-12 rounded-full object-cover border border-black/10"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-black text-white flex items-center justify-center font-bold text-lg uppercase shrink-0">
                    {(user.name || user.email || "U").slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-neutral-950 truncate">{user.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{user.email}</p>
                  <span className="inline-block mt-1.5 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {user.authProvider === "google" ? "Google Account" : "Registered Member"}
                  </span>
                </div>
              </div>

              {successMessage && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {successMessage}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/store"
                  onClick={onClose}
                  className="py-3 px-4 text-center rounded-full bg-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
                >
                  Browse Store
                </Link>
                <Link
                  href="/checkout"
                  onClick={onClose}
                  className="py-3 px-4 text-center rounded-full bg-white border border-black/15 text-black text-xs font-semibold hover:bg-neutral-100 transition-colors"
                >
                  Checkout
                </Link>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSubmitting}
                className="w-full py-2.5 text-xs font-semibold text-neutral-500 hover:text-black transition-colors cursor-pointer"
              >
                {isSubmitting ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Header Title & Subtitle */}
              <div className="pr-6">
                <h2 className="text-[28px] font-bold tracking-tight text-neutral-950 leading-tight">
                  {tab === "signin" ? "Welcome Back!" : "Create Account"}
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  {tab === "signin"
                    ? "Sign in to your LIGHTINMOTION account."
                    : "Register once for fast checkout & support."}
                </p>
              </div>

              {/* Clean Segmented Pill Switcher */}
              <div className="flex bg-black/[0.06] p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    setTab("signin");
                    resetMessages();
                  }}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-semibold transition-all rounded-full cursor-pointer",
                    tab === "signin"
                      ? "bg-white text-black shadow-xs"
                      : "text-neutral-600 hover:text-black"
                  )}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    resetMessages();
                  }}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-semibold transition-all rounded-full cursor-pointer",
                    tab === "register"
                      ? "bg-white text-black shadow-xs"
                      : "text-neutral-600 hover:text-black"
                  )}
                >
                  Register
                </button>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                  {errorMessage}
                </div>
              )}

              {successMessage && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 leading-relaxed">
                  {successMessage}
                </div>
              )}

              {showForgotHelp && (
                <div className="p-3 rounded-2xl bg-white/90 border border-black/10 text-xs text-neutral-600 leading-relaxed">
                  {googleEnabled ? (
                    <>
                      If you signed up with Google, tap <strong className="text-black">Continue with Google</strong> below. Otherwise contact{" "}
                    </>
                  ) : (
                    <>For password assistance, contact </>
                  )}
                  <span className="font-semibold text-black">lightinmotion34@gmail.com</span> with your registered email.
                </div>
              )}

              {/* Minimal Underline Inputs Form matching reference */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {tab === "register" && (
                  <div>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      aria-label="Full Name"
                      className={UNDERLINE_INPUT_CLASSES}
                    />
                  </div>
                )}

                <div>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    aria-label="Email Address"
                    className={UNDERLINE_INPUT_CLASSES}
                  />
                </div>

                <div>
                  <div className="relative flex items-center">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={tab === "register" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "register" ? "Password (min 6 chars)" : "Password"}
                      aria-label="Password"
                      className={cn(UNDERLINE_INPUT_CLASSES, "pr-9")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1 p-1 text-neutral-500 hover:text-black cursor-pointer transition-colors"
                    >
                      {showPassword ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.584 10.587a2 2 0 002.828 2.83M9.363 5.365A9.466 9.466 0 0112 5c4.478 0 8.268 2.943 9.543 7a9.97 9.97 0 01-1.563 3.029m-5.858.908A3 3 0 119.88 9.88" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.94 17.94A10.07 10.07 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 012.228-3.672" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {tab === "signin" && (
                    <div className="flex justify-end mt-1.5">
                      <button
                        type="button"
                        onClick={() => setShowForgotHelp((prev) => !prev)}
                        className="text-[11px] font-medium text-neutral-500 hover:text-black transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}
                </div>

                {/* Primary Solid Black Pill Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-6 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-semibold tracking-wide transition-all active:scale-[0.99] shadow-md cursor-pointer disabled:opacity-60 mt-2"
                >
                  {isSubmitting
                    ? tab === "signin"
                      ? "Logging in..."
                      : "Creating Account..."
                    : tab === "signin"
                      ? "Log In"
                      : "Register"}
                </button>
              </form>

              {/* Divider + Continue with Google Pill (shown automatically when Google OAuth keys are configured) */}
              {googleEnabled && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-black/10" />
                    <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">
                      or
                    </span>
                    <div className="h-px flex-1 bg-black/10" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full flex items-center justify-center gap-2.5 py-3 px-5 rounded-full bg-white hover:bg-neutral-50 border border-black/12 text-neutral-900 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
