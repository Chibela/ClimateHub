import { supabase } from "@/lib/supabaseClient";
import type { FeedApi } from "../types";
import { mockFeedApi } from "./mockFeedApi";
import { supabaseFeedApi } from "./supabaseFeedApi";

/**
 * Which backend the feed uses. Supabase when it's configured, unless
 * VITE_FEED_SOURCE=mock (handy for UI work without touching real data).
 */
export const feedSource: "mock" | "supabase" =
  import.meta.env.VITE_FEED_SOURCE === "mock" || !supabase ? "mock" : "supabase";

export const feedApi: FeedApi = feedSource === "mock" ? mockFeedApi : supabaseFeedApi;
