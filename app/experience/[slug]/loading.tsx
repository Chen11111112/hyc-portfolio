import styles from "./page.module.scss";

export default function Loading() {
  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <p className={styles.loading}>LOADING…</p>
      </div>
    </main>
  );
}
