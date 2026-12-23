import { signIn } from "@/lib/auth/auth-client";

import { OAuthProviderRow, type Provider } from "../OAuthProviderRow";

import type { AdminTranslate } from "@/lib/i18n/messages";

type SignInProviderSectionProps = {
  providers: Provider[];
  callbackURL: string;
  translate: AdminTranslate;
};

// Social sign-in, below the email form and separated from it by a divider.
export function SignInProviderSection({
  providers,
  callbackURL,
  translate,
}: SignInProviderSectionProps) {
  if (!providers.length) {
    return null;
  }

  const signInWithProvider = async (provider: Provider) => {
    await signIn.social({ provider, callbackURL });
  };

  return (
    <div className="mt-4">
      <div className="admin-divider mb-4 text-xs text-(--text-muted)">
        {translate("auth.or")}
      </div>
      <OAuthProviderRow
        onProviderAction={signInWithProvider}
        providers={providers}
        compact
      />
    </div>
  );
}
