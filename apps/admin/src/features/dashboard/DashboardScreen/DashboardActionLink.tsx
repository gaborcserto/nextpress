import Link from "next/link";
import { FaChevronRight } from "react-icons/fa";

import styles from "./DashboardScreen.module.css";

export function DashboardActionLink({
  href,
  label,
  footer = false,
}: {
  href: string;
  label: string;
  footer?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`${styles.actionLink} ${footer ? styles.footerLink : ""}`}
    >
      <span className={styles.actionLabel}>
        {label.replace(/\s*\u2192\s*$/, "")}
        <FaChevronRight aria-hidden="true" />
      </span>
    </Link>
  );
}
