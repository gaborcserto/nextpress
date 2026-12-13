import type {
  AnchorHTMLAttributes,
  ComponentPropsWithRef,
  ComponentType,
  SVGProps,
  ReactNode,
} from "react";

import type { ButtonVariant, UiColor, UiSize } from "@/ui/theme/types";

export type ButtonAppearance = {
  variant?: ButtonVariant;
  color?: Extract<UiColor, "default" | "primary" | "neutral" | "error">;
  size?: Exclude<UiSize, "xl">;
  fullWidth?: boolean;
  active?: boolean;
  className?: string;
};

type ButtonIcon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

export type IconProps = {
  icon?: ButtonIcon;
  rightIcon?: ButtonIcon;
  iconSize?: number;
};

export type NativeAdminButtonProps = ComponentPropsWithRef<"button"> &
  Omit<ButtonAppearance, "active">;

export type AdminButtonProps = NativeAdminButtonProps &
  Omit<IconProps, "rightIcon">;

export type AdminIconButtonProps = Omit<
  AdminButtonProps,
  "children" | "fullWidth" | "wide"
> & {
  icon: ButtonIcon;
  "aria-label": string;
  children?: never;
  shape?: "circle" | "square";
};

type TextToggleProps = Omit<AdminButtonProps, "children"> & {
  children: Exclude<ReactNode, undefined>;
};

export type AdminToggleButtonProps = (
  | Omit<AdminIconButtonProps, "aria-pressed">
  | Omit<TextToggleProps, "aria-pressed">
) & { pressed: boolean };

export type AdminAsyncButtonProps = Omit<AdminButtonProps, "aria-busy"> & {
  loading: boolean;
  loadingLabel?: ReactNode;
};

type LinkBaseProps = AnchorHTMLAttributes<HTMLAnchorElement> &
  ButtonAppearance & {
    prefetch?: boolean;
    disabled?: boolean;
    loading?: boolean;
  };

export type LinkButtonProps = Omit<LinkBaseProps, keyof IconProps> & {
  href: string;
  children: ReactNode;
};

type LinkIconButtonBaseProps = Omit<LinkBaseProps, "aria-label"> & {
  href: string;
  "aria-label": string;
};

export type LinkIconButtonProps = LinkIconButtonBaseProps &
  IconProps & {
    children?: ReactNode;
  };
