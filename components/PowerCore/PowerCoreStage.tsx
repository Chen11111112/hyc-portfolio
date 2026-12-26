"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PARTS, partHref, type PartSlug } from "@/lib/parts";
import { SITE_DESCRIPTION } from "@/lib/site";
import Loader from "./Loader";
import styles from "./PowerCore.module.scss";

// The canvas needs WebGL / window, so it is client-only (`ssr: false` must live in a Client Component).
const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => <Loader progress={0} done={false} />,
});

/** How long the camera pushes in before the route changes. */
const LAUNCH_MS = 850;

const REDUCED = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export default function PowerCoreStage() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState<PartSlug | null>(null);
  const [focused, setFocused] = useState<PartSlug | null>(null);
  /** Picked by a tap on a touch screen; a second tap opens it. */
  const [armed, setArmed] = useState<PartSlug | null>(null);
  const [launching, setLaunching] = useState<PartSlug | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const labelRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setArmed(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const launch = useCallback(
    (slug: PartSlug) => {
      if (launching) return;
      const href = partHref(slug);
      if (reducedMotion) {
        router.push(href);
        return;
      }
      setLaunching(slug);
      timer.current = window.setTimeout(() => router.push(href), LAUNCH_MS);
    },
    [launching, reducedMotion, router],
  );

  const onTap = useCallback(
    (slug: PartSlug, touch: boolean) => {
      if (!touch || armed === slug) launch(slug);
      else setArmed(slug);
    },
    [armed, launch],
  );

  const onMiss = useCallback(() => setArmed(null), []);

  const active = launching ?? hovered ?? focused ?? armed;

  // The label keeps showing the last part while it fades out.
  const [labelSlug, setLabelSlug] = useState<PartSlug | null>(null);
  if (active && active !== labelSlug) setLabelSlug(active);
  const labelPart = PARTS.find((p) => p.slug === labelSlug);
  const isArmed = armed !== null && active === armed;

  return (
    <main className={styles.stage} data-launching={launching ? "" : undefined}>
      <div
        className={styles.canvasWrap}
        style={{ cursor: hovered ? "pointer" : undefined }}
        // R3F doesn't re-run the hit test when the pointer leaves the canvas (e.g. onto the buttons).
        onPointerLeave={() => setHovered(null)}
      >
        <Scene
          active={active}
          launching={launching}
          labelRef={labelRef}
          reducedMotion={reducedMotion}
          onHover={setHovered}
          onTap={onTap}
          onMiss={onMiss}
        />
        <div ref={labelRef} className={styles.labelAnchor} aria-hidden>
          {labelPart && (
            <div className={styles.label} data-show={active && !launching ? "" : undefined}>
              <span className={styles.labelEn}>{labelPart.en}</span>
              <strong>{labelPart.label}</strong>
              {!launching && <span className={styles.labelHint}>{isArmed ? "再點一次進入" : "點擊進入"}</span>}
            </div>
          )}
        </div>
      </div>

      <header className={styles.header}>
        <p className={styles.kicker}>Power Core · 7 Components</p>
        <h1 className={styles.brand}>
          Hy.C <span>陳泓毓</span>
        </h1>
        <p className={styles.intro}>{SITE_DESCRIPTION}</p>
        <p className={styles.hint}>
          <span className={styles.hintDot} aria-hidden />
          <span className={styles.hintMouse}>把游標移到零件上查看，點擊進入</span>
          <span className={styles.hintTouch}>點一下零件查看，再點一次進入</span>
        </p>
      </header>

      <nav className={styles.nav} aria-label="經歷分類">
        <ul>
          {PARTS.map((p, i) => (
            <li key={p.slug}>
              <Link
                href={partHref(p.slug)}
                className={styles.navBtn}
                data-active={active === p.slug || undefined}
                onMouseEnter={() => setFocused(p.slug)}
                onMouseLeave={() => setFocused((f) => (f === p.slug ? null : f))}
                onFocus={() => setFocused(p.slug)}
                onBlur={() => setFocused((f) => (f === p.slug ? null : f))}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  launch(p.slug);
                }}
              >
                <span className={styles.navIdx}>
                  {String(i + 1).padStart(2, "0")} <span className={styles.navPart}>{p.component}</span>
                </span>
                <span className={styles.navLabel}>{p.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
