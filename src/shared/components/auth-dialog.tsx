"use client";

import React, { useState } from "react";
import { X, UserCircle2, LogOut, Loader2, ShieldCheck } from "lucide-react";
import type { UserProfile } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onAuthChange: (user: UserProfile | null) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

export function AuthDialog({ open, onClose, user, onAuthChange, onNotify }: AuthDialogProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "register"
            ? { action: "register", email, password, name }
            : { action: "login", email, password }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed.");
      onAuthChange(data.user);
      onNotify(
        mode === "register" ? "Account created & workspace synced!" : "Signed in & workspace restored!",
        "success"
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Authentication failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      onAuthChange(null);
      onNotify("Signed out.", "success");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-3xl border border-border elevated-card overflow-hidden animate-rise p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCircle2 className="w-5 h-5 text-primary" />
            <h2 className="text-base font-bold">{user ? "Account & Sync" : mode === "login" ? "Sign In" : "Create Account"}</h2>
          </div>
          <button type="button" onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted">
            <X className="w-4 h-4" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-3.5 space-y-1 text-xs">
              <p className="font-semibold text-sm">{user.name}</p>
              <p className="text-muted-foreground">{user.email}</p>
              <p className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 pt-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Library, chats & projects synced
              </p>
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={() => void logout()} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              Sign Out
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3 text-xs">
            {mode === "register" && (
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="w-full h-9 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary/50"
              />
            )}
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full h-9 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary/50"
            />
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full h-9 rounded-xl border border-border bg-background px-3 outline-none focus:border-primary/50"
            />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === "login" ? "Sign In & Sync Workspace" : "Create Account"}
            </Button>
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
              className="w-full text-center text-[11px] text-muted-foreground hover:text-foreground pt-1"
            >
              {mode === "login" ? "Need an account? Create one" : "Already have an account? Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
