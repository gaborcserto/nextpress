import type { AvatarSize } from "@/ui/theme/types";

export type UserAvatarProps = {
  ariaLabel?: string;
  name?: string | null;
  image?: string | null;
  size?: AvatarSize;
  className?: string;
};
