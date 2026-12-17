import { ProfileProvider } from "../hooks/useProfile";
import Feed from "./Feed";
import ProfileCard from "./ProfileCard";
import { ToastProvider } from "./Toast";

/**
 * Community layout (CSS grid areas in feed.css):
 *   desktop  profile | search + posts | create a post (news panel later, below it)
 *   tablet   profile | create a post, then search + posts
 *   phone    compact profile, create a post, search + posts
 * <Feed /> renders two grid items: the composer and the post column.
 */
export default function CommunityPage() {
  return (
    <ToastProvider>
      <ProfileProvider>
        <div className="community-layout">
          <h1 className="feed-sr-only">Community</h1>
          <aside className="community-layout__profile" aria-label="Your profile">
            <ProfileCard />
          </aside>
          <Feed />
        </div>
      </ProfileProvider>
    </ToastProvider>
  );
}
