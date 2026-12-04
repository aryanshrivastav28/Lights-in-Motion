"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { PublicCustomerUser } from "@/lib/data/customers-store";

interface AuthContextType {
  user: PublicCustomerUser | null;
  isLoading: boolean;
  googleEnabled: boolean;
  authModalOpen: boolean;
  authDefaultTab: "signin" | "register";
  authBanner: { type: "success" | "error"; message: string } | null;
  openAuthModal: (tab?: "signin" | "register") => void;
  closeAuthModal: () => void;
  clearAuthBanner: () => void;
  refreshSession: () => Promise<void>;
  setAuthenticatedUser: (user: PublicCustomerUser | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicCustomerUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<"signin" | "register">("signin");
  const [authBanner, setAuthBanner] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setUser(data.user || null);
        setGoogleEnabled(Boolean(data.googleEnabled));
      }
    } catch {
      // ignore offline session check failure
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      const authStatus = url.searchParams.get("auth");
      const authError = url.searchParams.get("auth_error");

      if (authStatus === "google_success") {
        setAuthBanner({ type: "success", message: "Signed in with Google successfully." });
        url.searchParams.delete("auth");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      } else if (authError) {
        const map: Record<string, string> = {
          google_not_configured:
            "Google Sign-In needs GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET added in Vercel Environment Variables. You can still Register & Sign In with email right below!",
          cancelled: "Google sign-in was cancelled.",
          invalid_state: "Google sign-in session expired. Please try again.",
          google_token_failed: "Could not complete Google verification. Please try again.",
          google_profile_failed: "Could not retrieve your Google profile email.",
          google_failed: "Google sign-in failed. Please try again.",
        };
        setAuthBanner({
          type: "error",
          message: map[authError] || "Authentication could not be completed.",
        });
        setAuthDefaultTab("signin");
        setAuthModalOpen(true);
        url.searchParams.delete("auth_error");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    }
  }, [refreshSession]);

  const openAuthModal = useCallback((tab: "signin" | "register" = "signin") => {
    setAuthDefaultTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const clearAuthBanner = useCallback(() => {
    setAuthBanner(null);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {}
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        googleEnabled,
        authModalOpen,
        authDefaultTab,
        authBanner,
        openAuthModal,
        closeAuthModal,
        clearAuthBanner,
        refreshSession,
        setAuthenticatedUser: setUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
