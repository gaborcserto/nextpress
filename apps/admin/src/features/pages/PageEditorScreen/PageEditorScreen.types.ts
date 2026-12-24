export type PageEditorScreenProps = {
  /**
   * When id is present the screen works in edit mode.
   * When id is missing the screen works in create mode.
   */
  id?: string;
  /** The dedicated Homepage editor opens the Homepage here; the Pages route forwards it to that editor. */
  homepageEditor?: boolean;
};
