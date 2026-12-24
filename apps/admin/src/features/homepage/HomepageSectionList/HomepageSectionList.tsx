import { Fragment, useEffect, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  SortableDragPreview,
  SortableDropPlaceholder,
  sortableHandleId,
  useSortableReorder,
} from "@/ui/components/Sortable";
import { Section } from "@/ui/primitives";

import { HomepageSectionRow } from "../HomepageSectionRow/HomepageSectionRow";

import type { HomepageSectionKey } from "@nextpress/shared/homepage-settings";
import type { ReactNode } from "react";

import type { HomepageSectionContent } from "../HomepageSectionRow/HomepageSectionRow";

export type HomepageSectionView = HomepageSectionContent & {
  key: HomepageSectionKey;
  body: ReactNode;
};

// The drop target of a section: where it was, and where it lands in the list.
type SectionTarget = { from: number; index: number };

/**
 * The optional sections in their display order, in one panel like the Menus structure. A row is
 * reordered by drag or by the arrow keys on its handle; a live region reports the new position, and
 * focus stays on the moved handle.
 */
export function HomepageSectionList({
  sections,
  disabled,
  onOrderChange,
}: {
  sections: HomepageSectionView[];
  disabled: boolean;
  onOrderChange: (order: HomepageSectionKey[]) => void;
}) {
  const translate = useTranslations();
  const [announcement, setAnnouncement] = useState("");
  // The section whose handle should take focus after the parent renders the new order.
  const focusAfterRender = useRef<HomepageSectionKey | null>(null);
  const keys = sections.map((section) => section.key);
  // The sortable hook reports ids as plain strings, so the lookup compares them against the keys.
  const indexOfKey = (id: string) => keys.findIndex((key) => key === id);

  useEffect(() => {
    const key = focusAfterRender.current;

    if (key) {
      focusAfterRender.current = null;
      document.getElementById(sortableHandleId(key))?.focus();
    }
  }, [sections]);

  const move = (from: number, to: number) => {
    const moved = sections[from];

    if (!moved || to < 0 || to >= sections.length || from === to) {
      return;
    }

    const order = [...keys];
    order.splice(from, 1);
    order.splice(to, 0, moved.key);
    focusAfterRender.current = moved.key;
    setAnnouncement(
      translate("homepage.order.moved", {
        section: moved.title,
        position: to + 1,
        count: sections.length,
      }),
    );
    onOrderChange(order);
  };

  const { drag, placeholderIndex, getHandleProps } =
    useSortableReorder<SectionTarget>({
      disabled,
      order: keys,
      onKeyboardMove: (key, direction) => {
        const from = indexOfKey(key);

        move(from, from + direction);
      },
      restingTarget: (key) => {
        const from = indexOfKey(key);

        return from < 0 ? null : { from, index: from };
      },
      projectTarget: ({ id, slotIndex }) => ({
        from: indexOfKey(id),
        index: Math.min(slotIndex, sections.length - 1),
      }),
      isSameTarget: (current, next) =>
        current.from === next.from && current.index === next.index,
      placeholderIndex: ({ from, index }) => (index < from ? index : index + 1),
      commit: (_key, target) => move(target.from, target.index),
    });

  const dragged = sections.find((section) => section.key === drag?.id);

  return (
    <Section
      title={translate("homepage.sections.title")}
      desc={translate("homepage.order.hint")}
    >
      <ol data-sortable-list className="space-y-3">
        {sections.map(({ key, body, ...row }, index) => (
          <Fragment key={key}>
            {placeholderIndex === index && drag ? (
              <SortableDropPlaceholder height={drag.height} />
            ) : null}
            <HomepageSectionRow
              {...row}
              id={key}
              disabled={disabled}
              dragging={drag?.id === key}
              handleProps={getHandleProps(key)}
              handleLabel={translate("homepage.order.dragNamed", {
                section: row.title,
              })}
              handleTitle={translate("homepage.order.dragHint")}
              handleDisabled={disabled || sections.length < 2}
            >
              {body}
            </HomepageSectionRow>
          </Fragment>
        ))}
        {placeholderIndex === sections.length && drag ? (
          <SortableDropPlaceholder height={drag.height} />
        ) : null}
      </ol>
      {drag && dragged ? (
        <SortableDragPreview drag={drag} label={dragged.title} />
      ) : null}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </Section>
  );
}
