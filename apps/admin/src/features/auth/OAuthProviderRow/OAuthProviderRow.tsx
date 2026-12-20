"use client";

import { useState } from "react";
import {
  FaApple,
  FaGoogle,
  FaTwitter,
  FaGithub,
  FaFacebook,
  FaDiscord,
} from "react-icons/fa";

import { AdminAsyncButton } from "@/ui/primitives";

import type {
  Provider,
  ProviderIconMap,
  OAuthProviderRowProps,
} from "./OAuthProviderRow.types";

const ICONS: ProviderIconMap = {
  apple: FaApple,
  google: FaGoogle,
  twitter: FaTwitter,
  github: FaGithub,
  facebook: FaFacebook,
  discord: FaDiscord,
};

export function OAuthProviderRow({
  onProviderAction,
  providers = ["facebook", "google", "github"],
  compact = false,
}: OAuthProviderRowProps) {
  const [loading, setLoading] = useState<Provider | null>(null);

  const handleProviderClick = async (provider: Provider) => {
    if (loading) {
      return;
    }

    setLoading(provider);

    try {
      await onProviderAction(provider);
    } finally {
      setLoading(null);
    }
  };

  const iconSize = compact ? 18 : 20;

  return (
    <div className="mb-2 flex w-full flex-col gap-2">
      {providers.map((provider) => {
        const Icon = ICONS[provider];
        const isLoading = loading === provider;

        return (
          <div key={provider} className="w-full">
            <AdminAsyncButton
              aria-label={provider}
              icon={() => <Icon size={iconSize} />}
              onClick={() => handleProviderClick(provider)}
              loading={isLoading}
              className={[
                "rounded-xl border border-(--surface-border) bg-(--surface-bg)",
                "hover:bg-(--surface-subtle) motion-safe:transition-colors",
                "flex h-11 w-full items-center justify-center",
                "px-5",
                "shadow-sm",
              ].join(" ")}
              variant="solid"
              color="neutral"
              size={compact ? "sm" : "md"}
              disabled={loading !== null}
            >
              <span className="ml-2 text-sm capitalize">{provider}</span>
            </AdminAsyncButton>
          </div>
        );
      })}
    </div>
  );
}
