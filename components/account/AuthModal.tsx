"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import { useAuth } from "@/context/AuthContext";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: "signin" | "register";
}

const DARK_INPUT_CLASSES = cn(
  "w-full bg-white/[0.04] border border-white/15 rounded-sm px-4 py-3 text-sm text-white placeholder:text-neutral-500 outline-none focus:border-white/50 transition-colors",
  "[&:-webkit-autofill]:[-webkit-text-fill-color:#ffffff] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#141414_inset]"
);

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultTab = "signin",
}) => {
  const { user, authBanner, clearAuthBanner, setAuthenticatedUser, signOut } = useAuth();
  const [tab, setTab] = useState<"signin" | "register">(defaultTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        user
          ? "YOUR ACCOUNT"
          : tab === "signin"
            ? "ACCOUNT SIGN IN"
            : "CREATE ACCOUNT"
      }
      subtitle="LIGHT IN MOTION"
    >
      {user ? (
        <div className="space-y-5">
          <div className="flex items-center gap-4 p-4 rounded-sm bg-white/[0.04] border border-white/10">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-12 h-12 rounded-full object-cover border border-white/20"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center font-bold text-lg uppercase shrink-0">
                {(user.name || user.email || "U").slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{user.name}</p>
              <p className="text-xs font-mono text-neutral-400 truncate">{user.email}</p>
              <span className="inline-block mt-1.5 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-sm bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {user.authProvider === "google" ? "Google Account" : "Registered Member"}
              </span>
            </div>
          </div>

          {successMessage && (
            <div className="p-3 rounded-sm bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 font-mono">
              {successMessage}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/store"
              onClick={onClose}
              className="py-3 px-4 text-center rounded-sm bg-white text-black text-xs font-mono font-semibold uppercase tracking-wider hover:bg-neutral-200 transition-colors"
            >
              Browse Store
            </Link>
            <Link
              href="/checkout"
              onClick={onClose}
              className="py-3 px-4 text-center rounded-sm border border-white/20 text-white text-xs font-mono uppercase tracking-wider hover:bg-white/10 transition-colors"
            >
              Go to Checkout
            </Link>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full border border-white/10 text-neutral-300 hover:text-white hover:bg-white/5"
            onClick={handleSignOut}
            disabled={isSubmitting}
          >
            {isSubmitting ? "SIGNING OUT..." : "SIGN OUT"}
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Tabs Switcher */}
          <div className="flex border border-white/10 p-1 rounded-sm">
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                resetMessages();
              }}
              className={cn(
                "flex-1 py-2 text-xs font-mono tracking-widest uppercase transition-colors rounded-sm cursor-pointer",
                tab === "signin"
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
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
                "flex-1 py-2 text-xs font-mono tracking-widest uppercase transition-colors rounded-sm cursor-pointer",
                tab === "register"
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
              )}
            >
              Register
            </button>
          </div>

          {/* Continue with Google Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-sm bg-white text-black hover:bg-neutral-200 transition-colors text-xs font-mono font-semibold tracking-wider uppercase cursor-pointer"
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

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
              OR USE EMAIL
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {errorMessage && (
            <div className="p-3 rounded-sm bg-red-500/15 border border-red-500/35 text-xs text-red-300 leading-relaxed">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-sm bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-300 leading-relaxed">
              {successMessage}
            </div>
          )}

          {showForgotHelp && (
            <div className="p-3 rounded-sm bg-white/[0.05] border border-white/15 text-xs text-neutral-300 leading-relaxed space-y-1.5">
              <p className="font-semibold text-white">Need help accessing your account?</p>
              <p>
                If you originally used Google, click <strong className="text-white">Continue with Google</strong> above. Otherwise contact LIGHTINMOTION support with your registered email address for verification.
              </p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === "register" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-2"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className={DARK_INPUT_CLASSES}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-2"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={DARK_INPUT_CLASSES}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="auth-password"
                  className="block text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400"
                >
                  Password
                </label>
                {tab === "signin" && (
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((prev) => !prev)}
                    className="text-[11px] font-mono text-neutral-400 hover:text-white transition-colors cursor-pointer"
                  >
                    FORGOT?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={tab === "register" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === "register" ? "Minimum 6 characters" : "Enter your password"}
                  className={cn(DARK_INPUT_CLASSES, "pr-16")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono uppercase tracking-wider text-neutral-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full mt-2"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? tab === "signin"
                  ? "SIGNING IN..."
                  : "CREATING ACCOUNT..."
                : tab === "signin"
                  ? "SIGN IN"
                  : "CREATE ACCOUNT"}
            </Button>
          </form>

          <p className="text-[11px] text-center text-neutral-400 font-sans">
            {tab === "signin" ? (
              <>
                New here?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    resetMessages();
                  }}
                  className="text-white underline hover:text-neutral-200 cursor-pointer"
                >
                  Register first
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("signin");
                    resetMessages();
                  }}
                  className="text-white underline hover:text-neutral-200 cursor-pointer"
                >
                  Sign In instead
                </button>
              </>
            )}
          </p>
        </div>
      )}
    </Modal>
  );
};

export default AuthModal;
