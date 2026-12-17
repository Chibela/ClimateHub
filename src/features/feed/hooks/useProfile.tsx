import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/auth/context";
import { feedApi, feedSource } from "../data";
import type { Profile, ProfileInput } from "../types";

const EMPTY: Profile = { alias: null, bio: null, avatarUrl: null };

interface ProfileContextValue {
  profile: Profile;
  /** The profile has been loaded (or failed to load) for this visitor. */
  ready: boolean;
  /** Bumped by startEditing() so the profile card can open and focus. */
  editRequest: number;
  startEditing: () => void;
  save: (input: ProfileInput) => Promise<Profile>;
}

const ProfileContext = createContext<ProfileContextValue>({
  profile: EMPTY,
  ready: false,
  editRequest: 0,
  startEditing: () => {},
  save: async () => EMPTY,
});

export function useProfile(): ProfileContextValue {
  return useContext(ProfileContext);
}

/** Loads this visitor's profile once and shares it with the whole page. */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, ready: authReady } = useAuth() as { user: { id: string } | null; ready: boolean };
  const enabled = feedSource === "mock" || authReady;
  const viewer = feedSource === "supabase" ? (user?.id ?? "") : "device";
  const [state, setState] = useState<{ viewer: string | null; profile: Profile }>({ viewer: null, profile: EMPTY });
  const [editRequest, setEditRequest] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    feedApi.getMyProfile().then(
      (profile) => active && setState({ viewer, profile }),
      (err) => {
        console.error("Couldn't load your profile", err);
        if (active) setState({ viewer, profile: EMPTY });
      }
    );
    return () => {
      active = false;
    };
  }, [enabled, viewer]);

  const save = useCallback(
    async (input: ProfileInput) => {
      const profile = await feedApi.saveMyProfile(input);
      setState({ viewer, profile });
      return profile;
    },
    [viewer]
  );

  const startEditing = useCallback(() => setEditRequest((n) => n + 1), []);

  const value = useMemo(
    () => ({ profile: state.profile, ready: state.viewer === viewer, editRequest, startEditing, save }),
    [state, viewer, editRequest, startEditing, save]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}
