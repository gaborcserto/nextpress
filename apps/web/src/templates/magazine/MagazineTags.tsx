import { TagIndex } from "@/components/public-content/TagIndex";
import { UiText } from "@/lib/i18n/client";

import styles from "./MagazineArchive.module.css";

import type { TagIndexProps } from "../types";

export function MagazineTags(props: TagIndexProps) {
  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <div className={styles.sectionHead}>
          <h1 className={styles.title}>
            <UiText id="taxonomy.tags" />
          </h1>
        </div>
      </header>
      <TagIndex {...props} />
    </div>
  );
}
