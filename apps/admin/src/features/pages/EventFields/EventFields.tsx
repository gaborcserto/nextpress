"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Field, FormGrid12, Input } from "@/ui/primitives";

import type { ChangeEvent } from "react";

import type { EventFieldsProps } from "./EventFields.types";

/**
 * Event-specific fields for event pages:
 * - start/end datetime
 * - location
 * - registration URL
 */
export default function EventFields({
  values,
  onChangeAction,
}: EventFieldsProps) {
  const translate = useTranslations();

  const handleChange =
    (key: "eventStart" | "eventEnd" | "eventLocation" | "registrationUrl") =>
    (e: ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      onChangeAction(key, raw ? raw : null);
    };

  return (
    <FormGrid12>
      <Field
        label={translate("pages.eventStart")}
        htmlFor="event-start"
        span={4}
      >
        <Input
          id="event-start"
          type="datetime-local"
          fullWidth
          value={values.eventStart ?? ""}
          onChange={handleChange("eventStart")}
        />
      </Field>

      <Field label={translate("pages.eventEnd")} htmlFor="event-end" span={4}>
        <Input
          id="event-end"
          type="datetime-local"
          fullWidth
          value={values.eventEnd ?? ""}
          onChange={handleChange("eventEnd")}
        />
      </Field>

      <Field
        label={translate("pages.location")}
        htmlFor="event-location"
        span={4}
      >
        <Input
          id="event-location"
          fullWidth
          placeholder={translate("pages.venue")}
          value={values.eventLocation ?? ""}
          onChange={handleChange("eventLocation")}
          clearable
        />
      </Field>

      <Field
        label={translate("pages.registrationUrl")}
        htmlFor="event-registration-url"
        span={12}
      >
        <Input
          id="event-registration-url"
          type="url"
          fullWidth
          placeholder="https://example.com/register"
          value={values.registrationUrl ?? ""}
          onChange={handleChange("registrationUrl")}
          clearable
        />
      </Field>
    </FormGrid12>
  );
}
