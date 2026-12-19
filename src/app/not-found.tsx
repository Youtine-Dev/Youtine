import Link from "next/link";

import styles from "./status.module.css";

export default function NotFound() {
  return (
    <main id="main" className={styles.container}>
      <h1 className={styles.title}>페이지를 찾을 수 없어요</h1>
      <Link href="/" className={styles.action}>
        홈으로
      </Link>
    </main>
  );
}
