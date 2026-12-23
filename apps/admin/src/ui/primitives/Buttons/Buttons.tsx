import Link from "next/link";

import { cx } from "@/ui/utils/class-names";

import type {
  AdminAsyncButtonProps,
  AdminButtonProps,
  AdminIconButtonProps,
  AdminToggleButtonProps,
  ButtonAppearance,
  LinkButtonProps,
  LinkIconButtonProps,
  NativeAdminButtonProps,
} from "./Buttons.types";

function buildClasses({
  variant = "solid",
  color = "default",
  size = "md",
  fullWidth,
  active,
  className,
}: ButtonAppearance) {
  return cx(
    "admin-button",
    size !== "md" && `admin-button-${size}`,
    color !== "default" && `admin-button-${color}`,
    variant !== "solid" && `admin-button-${variant}`,
    fullWidth && "w-full",
    active && "admin-button-active",
    className,
  );
}

function BaseButton({
  className,
  variant,
  color,
  size,
  fullWidth,

  type = "button",
  ...props
}: NativeAdminButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={buildClasses({
        variant,
        color,
        size,
        fullWidth,

        className,
      })}
    />
  );
}

export function AdminButton({
  icon: Icon,
  iconSize = 16,
  children,
  ...props
}: AdminButtonProps) {
  return (
    <BaseButton {...props}>
      {Icon && <Icon size={iconSize} aria-hidden="true" />}
      {children}
    </BaseButton>
  );
}

export function AdminIconButton({
  icon,
  shape = "square",
  className,
  ...props
}: AdminIconButtonProps) {
  return (
    <AdminButton
      {...props}
      icon={icon}
      className={cx(
        "admin-icon-button",
        shape === "circle" && "admin-button-circle",
        className,
      )}
    />
  );
}

export function AdminToggleButton({
  pressed,
  ...props
}: AdminToggleButtonProps) {
  if (props.children === undefined) {
    return <AdminIconButton {...props} aria-pressed={pressed} />;
  }

  return <AdminButton {...props} aria-pressed={pressed} />;
}

export function AdminAsyncButton({
  icon: Icon,
  iconSize = 16,
  children,
  loading,
  loadingLabel,
  disabled,
  ...props
}: AdminAsyncButtonProps) {
  const hasLoadingLabel = loadingLabel != null;
  const hasSeparateLoadingState = hasLoadingLabel || !Icon;
  const showLoadingState = loading && hasSeparateLoadingState;
  // Both states keep their grid space so translated loading labels do not resize the button.
  return (
    <BaseButton
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      <span className="admin-async-button-content">
        <span
          className="admin-async-button-state"
          aria-hidden={showLoadingState || undefined}
        >
          {!hasSeparateLoadingState && Icon && (
            <span className="admin-async-button-indicator" aria-hidden="true">
              <Icon
                size={iconSize}
                style={{ visibility: loading ? "hidden" : undefined }}
              />
              {loading && (
                <AsyncSpinner
                  iconSize={hasSeparateLoadingState ? undefined : iconSize}
                />
              )}
            </span>
          )}
          {hasLoadingLabel && Icon && (
            <Icon size={iconSize} aria-hidden="true" />
          )}
          {children}
        </span>
        {hasSeparateLoadingState && (
          <span className="admin-async-button-state" aria-hidden={!loading}>
            <span className="size-4 shrink-0" aria-hidden="true">
              {loading && (
                <AsyncSpinner
                  iconSize={hasSeparateLoadingState ? undefined : iconSize}
                />
              )}
            </span>
            {loadingLabel ?? children}
          </span>
        )}
      </span>
    </BaseButton>
  );
}

function AsyncSpinner({ iconSize }: { iconSize?: number }) {
  return (
    <span
      className="admin-spinner size-4 shrink-0"
      style={
        iconSize === undefined
          ? undefined
          : { inlineSize: iconSize, blockSize: iconSize }
      }
      aria-hidden="true"
    />
  );
}

/* ---------------- LinkButton ---------------- */

export function LinkButton({
  href,
  children,
  className,
  variant,
  color,
  size,
  fullWidth,

  active,
  disabled,
  loading,
  onClick,
  tabIndex,
  ...anchorProps
}: LinkButtonProps) {
  const isDisabled = !!disabled || !!loading;

  const classes = buildClasses({
    variant,
    color,
    size,
    fullWidth,
    active,
    className: cx(className, isDisabled && "pointer-events-none"),
  });

  return (
    <Link
      href={href}
      className={classes}
      aria-busy={loading || undefined}
      aria-disabled={isDisabled || undefined}
      tabIndex={isDisabled ? -1 : tabIndex}
      onClick={(e) => {
        if (isDisabled) {
          e.preventDefault();
          e.stopPropagation();

          return;
        }

        onClick?.(e);
      }}
      {...anchorProps}
    >
      <span className="inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}

/* ---------------- LinkIconButton ---------------- */

export function LinkIconButton({
  href,
  icon: Icon,
  rightIcon: RightIcon,
  iconSize = 16,
  children,
  className,
  variant,
  color,
  size,
  fullWidth,
  active,
  disabled,
  loading,
  onClick,
  tabIndex,
  "aria-label": ariaLabel,
  ...anchorProps
}: LinkIconButtonProps) {
  const isDisabled = !!disabled || !!loading;

  const classes = buildClasses({
    variant,
    color,
    size,
    fullWidth,
    active,
    className: cx(className, isDisabled && "pointer-events-none"),
  });

  return (
    <Link
      href={href}
      className={cx(classes, "admin-link-icon-button")}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      aria-disabled={isDisabled || undefined}
      tabIndex={isDisabled ? -1 : tabIndex}
      onClick={(e) => {
        if (isDisabled) {
          e.preventDefault();
          e.stopPropagation();

          return;
        }

        onClick?.(e);
      }}
      {...anchorProps}
    >
      <span className="inline-flex min-w-0 items-center gap-2 [&>svg]:shrink-0">
        {Icon && <Icon size={iconSize} aria-hidden="true" />}
        {children && <span>{children}</span>}
        {RightIcon && <RightIcon size={iconSize} aria-hidden="true" />}
      </span>
    </Link>
  );
}
