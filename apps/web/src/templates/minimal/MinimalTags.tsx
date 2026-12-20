import { TagIndex } from "@/components/public-content/TagIndex";
import { UiText } from "@/lib/i18n/client";

import styles from "./MinimalArchive.module.css";

import type { TagIndexProps } from "../types";

export function MinimalTags(props: TagIndexProps) {
  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <h1 className={styles.title}>
          <UiText id="taxonomy.tags" />
        </h1>
      </header>
      <TagIndex {...props} />
    </div>
  );
}
