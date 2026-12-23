import type { MenuTranslate } from "./menu-types";
import type { MenuFeedback } from "./use-menu-feedback";

type MenuAlertsProps = {
  feedback: MenuFeedback;
  destinationError: boolean;
  translate: MenuTranslate;
};

// Errors are announced as alerts; the transient move message is a polite live region.
export function MenuAlerts({
  feedback,
  destinationError,
  translate,
}: MenuAlertsProps) {
  return (
    <>
      {feedback.error && <p role="alert">{translate(feedback.error)}</p>}
      {destinationError && (
        <p role="alert">{translate("menus.destinationsError")}</p>
      )}
      {feedback.message && (
        <span className="sr-only" role="status">
          {feedback.message}
        </span>
      )}
    </>
  );
}
