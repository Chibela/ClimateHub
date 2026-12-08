import { createContext, useContext } from "react";

export const AuthContext = createContext({ user: null, ready: false, error: null });

/**
 * Current Supabase user. Every visitor is signed in anonymously on first
 * load, so `user` is set once `ready` is true (unless `error` is set).
 */
export function useAuth() {
  return useContext(AuthContext);
}
