import { useTranslations } from "@/lib/i18n/use-translations";

export default function RecordId({ id }: { id: string }) {
  const translate = useTranslations();

  return (
    <details className="text-xs text-(--text-muted)">
      <summary className="cursor-pointer">ID</summary>
      <input
        aria-label={translate("general.recordId")}
        className="w-full max-w-40 font-mono"
        value={id}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
    </details>
  );
}
