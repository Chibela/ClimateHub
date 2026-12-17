import { matchesFilters, type Comment, type FeedApi, type Id, type Post, type Profile } from "../types";
import { extractHashtags } from "../lib/format";
import { AliasTakenError } from "../lib/alias";
import { blobToDataUrl } from "../lib/image";
import { MOCK_ALIASES, MOCK_TAKEN_ALIASES, SEED_POSTS } from "./mockData";
import { getDeviceId, readJson, writeJson } from "./deviceId";

/**
 * In-memory backend for local development. Likes are remembered per
 * browser in localStorage (keyed by an anonymous device id), so a red
 * heart stays red after a refresh. New posts and comments last until
 * the page reloads. The visitor's profile is also kept in localStorage.
 */

type StoredPost = Omit<Post, "likedByMe" | "commentCount" | "hashtags" | "isMine">;
type StoredComment = Omit<Comment, "likedByMe">;

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

const posts: StoredPost[] = SEED_POSTS.map((p, i) => ({
  id: `m${i + 1}`,
  alias: p.alias,
  avatarUrl: null,
  text: p.text,
  topic: p.topic,
  media: p.media,
  createdAt: ago(p.minutesAgo),
  likeCount: p.likeCount,
}));

const comments = new Map<Id, StoredComment[]>(
  SEED_POSTS.map((p, i) => [
    `m${i + 1}`,
    p.comments
      .map((c, j) => ({
        id: `m${i + 1}-c${j + 1}`,
        postId: `m${i + 1}`,
        alias: c.alias,
        avatarUrl: null,
        text: c.text,
        createdAt: ago(c.minutesAgo),
        likeCount: c.likeCount,
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  ])
);

// Seed counts never include this browser's like; it's added on read.
const likesKey = `climatehub_mock_likes:${getDeviceId()}`;
const likes = readJson<{ posts: Id[]; comments: Id[] }>(likesKey, { posts: [], comments: [] });
const likedPosts = new Set<Id>(likes.posts);
const likedComments = new Set<Id>(likes.comments);
const saveLikes = () => writeJson(likesKey, { posts: [...likedPosts], comments: [...likedComments] });

const delay = (ms = 250 + Math.random() * 350) => new Promise((r) => setTimeout(r, ms));
const randomAlias = () => MOCK_ALIASES[Math.floor(Math.random() * MOCK_ALIASES.length)];

// Posts written in this tab, and this browser's profile (picture as a
// small data URL so it survives a refresh).
const minePosts = new Set<Id>();
const profileKey = `climatehub_mock_profile:${getDeviceId()}`;
let myProfile = readJson<Profile>(profileKey, { alias: null, bio: null, avatarUrl: null });
const author = () => ({ alias: myProfile.alias ?? randomAlias(), avatarUrl: myProfile.avatarUrl });

function toPost(p: StoredPost): Post {
  const liked = likedPosts.has(p.id);
  return {
    ...p,
    hashtags: extractHashtags(p.text),
    likeCount: p.likeCount + (liked ? 1 : 0),
    commentCount: comments.get(p.id)?.length ?? 0,
    likedByMe: liked,
    isMine: minePosts.has(p.id),
  };
}

function toComment(c: StoredComment): Comment {
  const liked = likedComments.has(c.id);
  return { ...c, likeCount: c.likeCount + (liked ? 1 : 0), likedByMe: liked };
}

export const mockFeedApi: FeedApi = {
  async listPosts({ offset, limit, ...filters }) {
    await delay();
    const matching = posts.filter((p) => matchesFilters(toPost(p), filters));
    return {
      posts: matching.slice(offset, offset + limit).map(toPost),
      hasMore: offset + limit < matching.length,
    };
  },

  async createPost({ text, topic, photos }) {
    await delay(400);
    const post: StoredPost = {
      id: `local-${crypto.randomUUID()}`,
      ...author(),
      text: text.trim(),
      topic,
      media: photos.map((p) => ({ url: URL.createObjectURL(p.file), alt: p.alt.trim() })),
      createdAt: new Date().toISOString(),
      likeCount: 0,
    };
    posts.unshift(post);
    minePosts.add(post.id);
    comments.set(post.id, []);
    return toPost(post);
  },

  async setPostLike(postId, liked) {
    await delay(150);
    if (liked) likedPosts.add(postId);
    else likedPosts.delete(postId);
    saveLikes();
  },

  async listComments(postId, limit) {
    await delay();
    const all = comments.get(postId) ?? [];
    return (limit ? all.slice(-limit) : all).map(toComment);
  },

  async addComment(postId, text) {
    await delay(300);
    const comment: StoredComment = {
      id: `local-${crypto.randomUUID()}`,
      postId,
      ...author(),
      text: text.trim(),
      createdAt: new Date().toISOString(),
      likeCount: 0,
    };
    const list = comments.get(postId) ?? [];
    list.push(comment);
    comments.set(postId, list);
    return toComment(comment);
  },

  async setCommentLike(commentId, liked) {
    await delay(150);
    if (liked) likedComments.add(commentId);
    else likedComments.delete(commentId);
    saveLikes();
  },

  async reportPost() {
    await delay(300);
  },

  async deletePost(post) {
    await delay(300);
    if (!minePosts.has(post.id)) throw new Error("Only the author can delete this post.");
    const i = posts.findIndex((p) => p.id === post.id);
    if (i !== -1) {
      posts[i].media.forEach((m) => m.url.startsWith("blob:") && URL.revokeObjectURL(m.url));
      posts.splice(i, 1);
    }
    comments.delete(post.id);
    minePosts.delete(post.id);
  },

  async getMyProfile() {
    await delay(150);
    return myProfile;
  },

  async saveMyProfile({ alias, bio, avatar }) {
    await delay(300);
    // A couple of names count as taken, like the real unique index.
    if (alias && MOCK_TAKEN_ALIASES.some((a) => a.toLowerCase() === alias.toLowerCase())) {
      throw new AliasTakenError();
    }
    const avatarUrl = avatar ? await blobToDataUrl(avatar) : avatar === null ? null : myProfile.avatarUrl;
    myProfile = { alias, bio, avatarUrl };
    writeJson(profileKey, myProfile);
    return myProfile;
  },
};
