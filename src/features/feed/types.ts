/**
 * Community feed data model. Everything is anonymous: there is no User
 * type. Posts and comments carry only a server-assigned alias.
 */

export const TOPICS = ["Cleanup", "Solar", "Recycling", "Trees", "Transport", "Food"] as const;
export type Topic = (typeof TOPICS)[number];

/** Database ids may be numbers or uuids depending on the table. */
export type Id = string | number;

export const MAX_POST_LENGTH = 2000;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_PHOTOS = 4;
export const PAGE_SIZE = 6;

export interface Media {
  url: string;
  alt: string;
}

/**
 * A visitor's own anonymous profile. Not an account: it belongs to the
 * anonymous session in this browser. Others only ever see the alias and
 * picture copied onto posts and comments.
 */
export interface Profile {
  /** null = a random "Anonymous ..." name on each post */
  alias: string | null;
  bio: string | null;
  avatarUrl: string | null;
}

export interface ProfileInput {
  alias: string | null;
  bio: string | null;
  /** A new picture, null to remove it, or undefined to keep the current one. */
  avatar?: Blob | null;
}

export interface Post {
  id: Id;
  /** e.g. "Anonymous Fern", or the author's chosen alias */
  alias: string;
  /** The author's picture when they posted, if any. */
  avatarUrl: string | null;
  text: string;
  /** A Topic, or a legacy flag (Question, Tip, ...) on older posts. */
  topic: string | null;
  /** Lower-case, without "#". */
  hashtags: string[];
  media: Media[];
  createdAt: string;
  likeCount: number;
  commentCount: number;
  /** Has this browser liked the post? */
  likedByMe: boolean;
  /** Was the post written from this browser? (Shows "Delete".) */
  isMine: boolean;
}

export interface Comment {
  id: Id;
  postId: Id;
  alias: string;
  avatarUrl: string | null;
  text: string;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
}

export type ReportReason = "spam" | "off_topic" | "harmful";

export const REPORT_REASONS: { value: ReportReason; label: string; hint: string }[] = [
  { value: "spam", label: "Spam", hint: "Ads, scams or repeated posts" },
  { value: "off_topic", label: "Off-topic", hint: "Not about climate or the community" },
  { value: "harmful", label: "Harmful", hint: "Harassment, hate or dangerous content" },
];

export interface NewPhoto {
  file: File;
  alt: string;
}

export interface NewPostInput {
  text: string;
  topic: Topic | null;
  photos: NewPhoto[];
}

export interface FeedFilters {
  /** Lower-case, without "#". */
  hashtag: string | null;
  /** Free text matched against the post (case-insensitive). */
  search: string | null;
  topic: Topic | null;
}

/** Does a post match the filters? (For live inserts and the mock.) */
export function matchesFilters(post: Post, { hashtag, search, topic }: FeedFilters): boolean {
  return (
    (!hashtag || post.hashtags.includes(hashtag)) &&
    (!topic || post.topic === topic) &&
    (!search || post.text.toLowerCase().includes(search.toLowerCase()))
  );
}

export interface PostPage {
  posts: Post[];
  hasMore: boolean;
}

export type PostChange =
  | { type: "insert"; post: Post }
  | { type: "update"; post: Post }
  | { type: "delete"; id: Id };

/**
 * Everything the feed needs from a backend. Swap the implementation in
 * data/index.ts; the components only ever talk to this interface.
 */
export interface FeedApi {
  /** Newest first, matching every filter that's set. */
  listPosts(query: FeedFilters & { offset: number; limit: number }): Promise<PostPage>;
  createPost(input: NewPostInput): Promise<Post>;
  setPostLike(postId: Id, liked: boolean): Promise<void>;
  /** The most recent `limit` comments (all when omitted), oldest first. */
  listComments(postId: Id, limit?: number): Promise<Comment[]>;
  addComment(postId: Id, text: string): Promise<Comment>;
  setCommentLike(commentId: Id, liked: boolean): Promise<void>;
  reportPost(postId: Id, reason: ReportReason): Promise<void>;
  /** Only the author can delete; their uploaded photos go too. */
  deletePost(post: Post): Promise<void>;
  /** This visitor's profile (all fields null when they haven't set one). */
  getMyProfile(): Promise<Profile>;
  /**
   * Save the profile used for future posts and comments. Throws
   * AliasTakenError when someone else holds the alias.
   */
  saveMyProfile(input: ProfileInput): Promise<Profile>;
  /** Live changes from other visitors. Returns an unsubscribe function. */
  subscribe?(onChange: (change: PostChange) => void): () => void;
}
