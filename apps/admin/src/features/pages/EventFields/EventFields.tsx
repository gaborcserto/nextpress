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
  return (
    <FormGrid12>
      <EventScheduleFields values={values} onChangeAction={onChangeAction} />
      <EventDetailFields values={values} onChangeAction={onChangeAction} />
    </FormGrid12>
  );
}

function EventScheduleFields({
  values,
  onChangeAction,
}: Pick<EventFieldsProps, "values" | "onChangeAction">) {
  const translate = useTranslations();

  return (
    <>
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
          onChange={eventChangeHandler("eventStart", onChangeAction)}
        />
      </Field>

      <Field label={translate("pages.eventEnd")} htmlFor="event-end" span={4}>
        <Input
          id="event-end"
          type="datetime-local"
          fullWidth
          value={values.eventEnd ?? ""}
          onChange={eventChangeHandler("eventEnd", onChangeAction)}
        />
      </Field>
    </>
  );
}

function EventDetailFields({
  values,
  onChangeAction,
}: Pick<EventFieldsProps, "values" | "onChangeAction">) {
  const translate = useTranslations();

  return (
    <>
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
          onChange={eventChangeHandler("eventLocation", onChangeAction)}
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
          onChange={eventChangeHandler("registrationUrl", onChangeAction)}
          clearable
        />
      </Field>
    </>
  );
}

// An empty input clears the stored value instead of saving an empty string.
function eventChangeHandler(
  key: "eventStart" | "eventEnd" | "eventLocation" | "registrationUrl",
  onChangeAction: EventFieldsProps["onChangeAction"],
) {
  return (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    onChangeAction(key, raw ? raw : null);
  };
}
