import React, { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { TURNSTILE_SITE_KEY, getCaptchaToken } from "../lib/captcha";
import { AuthContext } from "./context";

// Shared across mounts so React StrictMode's double effect doesn't create
// two anonymous users.
let sessionPromise = null;

function ensureSession(getToken) {
  sessionPromise ??= (async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session) return data.session;

    // New visitor: pass the human check (if enabled), then sign in.
    const captchaToken = getToken ? await getToken() : undefined;
    const res = await supabase.auth.signInAnonymously(
      captchaToken ? { options: { captchaToken } } : undefined
    );
    if (res.error) throw res.error;
    return res.data.session;
  })().catch((err) => {
    sessionPromise = null; // allow a retry on next mount
    throw err;
  });
  return sessionPromise;
}

export default function AuthProvider({ children }) {
  const captchaRef = useRef(null);
  const [state, setState] = useState(() =>
    supabase
      ? { user: null, ready: false, error: null }
      : { user: null, ready: true, error: "Supabase is not configured" }
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    // The old pseudo-auth id is no longer used.
    try {
      localStorage.removeItem("climatehub_user_id");
    } catch {
      // storage unavailable (private mode etc.) - nothing to clean up
    }

    const getToken = TURNSTILE_SITE_KEY ? () => getCaptchaToken(captchaRef.current) : null;

    ensureSession(getToken)
      .then((session) => {
        if (active) setState({ user: session.user, ready: true, error: null });
      })
      .catch((err) => {
        console.error("Anonymous sign-in failed", err);
        if (active) setState({ user: null, ready: true, error: err.message });
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active || event === "INITIAL_SESSION") return;
      setState((s) => ({ ...s, user: session?.user ?? null, ready: true }));
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={state}>
      {children}
      {/* Turnstile renders here; invisible unless a checkbox is needed. */}
      {TURNSTILE_SITE_KEY && <div ref={captchaRef} className="captcha-box" />}
    </AuthContext.Provider>
  );
}
