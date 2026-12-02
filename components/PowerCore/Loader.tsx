import styles from "./PowerCore.module.scss";

export default function Loader({ progress, done }: { progress: number; done: boolean }) {
  const pct = Math.round(progress);
  return (
    <div className={styles.loader} data-done={done || undefined} aria-hidden={done} role="status">
      <div className={styles.loaderInner}>
        <span className={styles.loaderKicker}>Hy.C / Power Core</span>
        <div className={styles.loaderBar}>
          <span style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
        <span className={styles.loaderPct}>
          {done ? "READY" : "LOADING"} <b>{String(pct).padStart(3, "0")}%</b>
        </span>
      </div>
    </div>
  );
}
