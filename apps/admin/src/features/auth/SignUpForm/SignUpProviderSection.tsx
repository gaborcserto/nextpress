import { signIn } from "@/lib/auth/auth-client";

import { OAuthProviderRow, type Provider } from "../OAuthProviderRow";

import type { AdminTranslate } from "@/lib/i18n/messages";

type SignUpProviderSectionProps = {
  providers: Provider[];
  callbackURL: string;
  translate: AdminTranslate;
};

// Social sign-up above the form, separated from it by a divider.
export function SignUpProviderSection({
  providers,
  callbackURL,
  translate,
}: SignUpProviderSectionProps) {
  if (!providers.length) {
    return null;
  }

  const signUpWithProvider = async (provider: Provider) => {
    await signIn.social({ provider, callbackURL });
  };

  return (
    <>
      <OAuthProviderRow
        onProviderAction={signUpWithProvider}
        providers={providers}
        compact
      />
      <div className="my-4">
        <div className="admin-divider text-xs text-(--text-muted)">
          {translate("auth.or")}
        </div>
      </div>
    </>
  );
}
