import { FaEye, FaEyeSlash, FaTimes } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import { FieldFeedback, FieldLabel, fieldDescription } from "../FieldFeedback";
import { inputClassName } from "./Input.classes";
import { useInput } from "./Input.hook";

import type { ReactNode } from "react";

import type { InputProps } from "./Input.types";

type InputField = ReturnType<typeof useInput>;

/** The native input attributes that pass straight through to the element. */
type NativeInputProps = Omit<
  InputProps,
  | "label"
  | "hint"
  | "error"
  | "variant"
  | "color"
  | "size"
  | "rounded"
  | "fullWidth"
  | "className"
  | "leftIcon"
  | "rightIcon"
  | "clearable"
  | "defaultValue"
>;

function Input(props: InputProps) {
  const {
    label,
    hint,
    error,
    variant,
    color,
    size,
    rounded,
    fullWidth,
    className,
    leftIcon,
    rightIcon,
    clearable = false,
    defaultValue,
    ...inputProps
  } = props;

  const field = useInput({ ...inputProps, defaultValue });
  const isPassword = field.isPassword;
  const hasLeftIcon = !!leftIcon;
  const showClearButton =
    !isPassword && clearable && String(field.currentValue) !== "";
  const showRightIcon = !isPassword && !!rightIcon && !clearable;

  const inputClasses = inputClassName({
    style: { variant, color, size, rounded, fullWidth, className },
    hasLeadingIcon: hasLeftIcon,
    hasTrailingControl: isPassword || showRightIcon || showClearButton,
  });

  const describedBy = fieldDescription({
    id: field.inputId,
    hint,
    error,
    describedBy: inputProps["aria-describedby"],
  });

  return (
    <div className="form-control w-full relative">
      <FieldLabel
        id={field.inputId}
        label={label}
        required={inputProps.required}
      />
      <InputBox
        field={field}
        inputProps={inputProps}
        inputClasses={inputClasses}
        describedBy={describedBy}
        hasError={Boolean(error)}
        leftIcon={leftIcon}
        rightIcon={showRightIcon ? rightIcon : undefined}
        showClearButton={showClearButton}
        onClearAction={field.clear}
      />
      <FieldFeedback id={field.inputId} hint={hint} error={error} />
    </div>
  );
}

/** The control itself with its decorations: leading and trailing icons, password toggle and clear. */
function InputBox({
  field,
  inputProps,
  inputClasses,
  describedBy,
  hasError,
  leftIcon,
  rightIcon,
  showClearButton,
  onClearAction,
}: {
  field: InputField;
  inputProps: NativeInputProps;
  inputClasses: string;
  describedBy: string | undefined;
  hasError: boolean;
  leftIcon: ReactNode;
  rightIcon: ReactNode;
  showClearButton: boolean;
  onClearAction: () => void;
}) {
  return (
    <div className="relative">
      {leftIcon && <InputAdornment side="start">{leftIcon}</InputAdornment>}

      <input
        {...inputProps}
        id={field.inputId}
        type={field.actualType}
        aria-invalid={hasError ? true : inputProps["aria-invalid"]}
        aria-describedby={describedBy}
        className={inputClasses}
        value={field.currentValue}
        onChange={field.handleChange}
      />

      {field.isPassword && (
        <PasswordVisibilityToggle
          visible={field.showPassword}
          disabled={inputProps.disabled}
          onToggleAction={() => field.setShowPassword((value) => !value)}
        />
      )}

      {showClearButton && (
        <ClearInputButton
          disabled={inputProps.disabled || inputProps.readOnly}
          onClearAction={onClearAction}
        />
      )}

      {rightIcon && <InputAdornment side="end">{rightIcon}</InputAdornment>}
    </div>
  );
}

/** A decorative icon at the start or end of the field; it never takes pointer or screen-reader focus. */
function InputAdornment({
  side,
  children,
}: {
  side: "start" | "end";
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`absolute ${side === "start" ? "start-3" : "end-3"} top-1/2 -translate-y-1/2 opacity-70 pointer-events-none`}
    >
      {children}
    </span>
  );
}

function PasswordVisibilityToggle({
  visible,
  disabled,
  onToggleAction,
}: {
  visible: boolean;
  disabled?: boolean;
  onToggleAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <button
      type="button"
      aria-label={translate("general.showPassword")}
      aria-pressed={visible}
      disabled={disabled}
      className="absolute end-1 top-1/2 z-20 grid size-(--target-min) -translate-y-1/2 place-items-center rounded-(--radius-control) text-(--control-icon) enabled:hover:text-(--control-icon-hover) focus-visible:outline-(length:--focus-width) focus-visible:outline-offset-(--focus-offset) focus-visible:outline-(--focus-color)"
      onClick={onToggleAction}
    >
      {visible ? (
        <FaEyeSlash size={18} aria-hidden="true" />
      ) : (
        <FaEye size={18} aria-hidden="true" />
      )}
    </button>
  );
}

function ClearInputButton({
  disabled,
  onClearAction,
}: {
  disabled?: boolean;
  onClearAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <button
      type="button"
      aria-label={translate("general.clearInput")}
      disabled={disabled}
      className="admin-button admin-button-ghost admin-button-circle absolute end-1 top-1/2 -translate-y-1/2"
      onClick={onClearAction}
    >
      <FaTimes size={16} aria-hidden="true" />
    </button>
  );
}

export default Input;
