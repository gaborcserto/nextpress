/**
 * Arrow keys move through the options and wrap at the ends. From no active option, ArrowDown starts at
 * the first option and ArrowUp at the last.
 */
export function nextActiveOption({
  key,
  activeId,
  activeIndex,
  optionCount,
}: {
  key: "ArrowDown" | "ArrowUp";
  activeId: string | undefined;
  activeIndex: number | null;
  optionCount: number;
}) {
  const step = key === "ArrowDown" ? 1 : -1;
  const current = activeId ? (activeIndex ?? 0) : step === 1 ? -1 : 0;

  return (current + step + optionCount) % optionCount;
}
