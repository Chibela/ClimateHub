import { useState } from "react";
import { UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

interface AvatarProps {
  /** Profile picture; the generic anonymous icon when missing or broken. */
  src?: string | null;
  size?: "sm" | "md" | "lg";
}

const ICON = { sm: 16, md: 22, lg: 34 };

/** Decorative: the alias next to it is the accessible name. */
export default function Avatar({ src, size = "md" }: AvatarProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = src && failed !== src;

  return (
    <span className={cn("feed-avatar", size !== "md" && `feed-avatar--${size}`)} aria-hidden="true">
      {showImage ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} />
      ) : (
        <UserRound size={ICON[size]} strokeWidth={2} />
      )}
    </span>
  );
}
