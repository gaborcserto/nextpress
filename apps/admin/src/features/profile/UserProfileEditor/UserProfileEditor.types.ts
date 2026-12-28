import type { RoleName } from "@/lib/auth/roles";

// The avatar as the Media Library describes it; null means no local avatar (the provider image or initials show).
export type ProfileAvatar = {
  id: string;
  url: string;
  alt: string | null;
};

// Editable values as the user sees them. Saving compares these against the last server-confirmed profile.
export type ProfileDraft = {
  name: string;
  firstName: string;
  lastName: string;
  website: string;
  biography: string;
  avatar: ProfileAvatar | null;
  role: RoleName;
};

export type ProfileFailures = {
  profile: boolean;
  role: boolean;
};
