import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getExperienceContent, POSTER_ALT, type Entry } from "@/lib/experience";
import { getPart, PARTS, partHref } from "@/lib/parts";
import { JsonLd, partDescription, partJsonLd } from "@/lib/seo";
import { OPEN_GRAPH, SHARE_IMAGE } from "@/lib/site";
import styles from "./page.module.scss";

export const dynamicParams = false;

export function generateStaticParams() {
  return PARTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/experience/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const part = getPart(slug);
  if (!part) return {};
  const url = partHref(part.slug);
  const description = partDescription(part);
  const title = `${part.label} | Hy.C 陳泓毓`;
  return {
    title: part.label,
    description,
    alternates: { canonical: url },
    openGraph: { ...OPEN_GRAPH, url, title, description },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}

function EntryList({ entries }: { entries: Entry[] }) {
  return (
    <ul className={styles.list}>
      {entries.map((e, ei) => (
        <li key={`${ei}-${e.text}`} className={styles.entry}>
          <div className={styles.entryMain}>
            {e.href ? (
              <a href={e.href} target="_blank" rel="noopener noreferrer" className={styles.entryLink}>
                {e.text} <span aria-hidden>↗</span>
              </a>
            ) : (
              <span>{e.text}</span>
            )}
            {e.note && <span className={styles.note}>{e.note}</span>}
            {e.detail && <p className={styles.detail}>{e.detail}</p>}
            {e.tags && e.tags.length > 0 && (
              <ul className={styles.tags}>
                {e.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
          </div>
          {e.year && <span className={styles.year}>{e.year}</span>}
        </li>
      ))}
    </ul>
  );
}

export default async function ExperiencePage(props: PageProps<"/experience/[slug]">) {
  const { slug } = await props.params;
  const part = getPart(slug);
  if (!part) notFound();

  const { groups, accordion, photos, links } = getExperienceContent(part.slug);
  const index = PARTS.indexOf(part);
  const prev = PARTS[(index + PARTS.length - 1) % PARTS.length];
  const next = PARTS[(index + 1) % PARTS.length];

  return (
    <main className={styles.page}>
      <JsonLd data={partJsonLd(part)} />
      <div className={styles.inner}>
        <nav className={styles.top}>
          <Link href="/" className={styles.back}>
            ← 回到動力核心
          </Link>
          <span className={styles.counter}>
            {String(index + 1).padStart(2, "0")} / {String(PARTS.length).padStart(2, "0")}
          </span>
        </nav>

        <header className={styles.header}>
          <p className={styles.kicker}>
            {part.en} <span>· {part.component}</span>
          </p>
          <h1 className={styles.title}>{part.label}</h1>
          {links && links.length > 0 && (
            <div className={styles.links}>
              {links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className={styles.linkBtn}>
                  <span className={styles.linkLabel}>
                    {l.label} <span aria-hidden>↗</span>
                  </span>
                  <span className={styles.linkCaption}>{l.caption}</span>
                </a>
              ))}
            </div>
          )}
        </header>

        {photos.length > 0 && (
          <div className={styles.photos} data-count={photos.length}>
            {photos.map((p, i) => {
              const photo =
                typeof p === "number" ? { src: `/${p}.png`, width: 1800, height: 1800, alt: POSTER_ALT[p] ?? `${part.label}照片` } : p;
              return (
                <Image
                  key={photo.src}
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  data-portrait={photo.height > photo.width || undefined}
                  sizes="(max-width: 760px) 50vw, 300px"
                  priority={i === 0}
                />
              );
            })}
          </div>
        )}

        {accordion ? (
          // Native <details>: the shared name keeps one group open at a time, without client JS.
          <div className={styles.folds}>
            {groups.map((g, gi) => (
              <details key={g.label ?? gi} name={part.slug} open={gi === 0} className={styles.fold}>
                <summary className={styles.foldHead}>
                  <h2 className={styles.foldLabel}>{g.label}</h2>
                  <span className={styles.foldCount}>{g.entries.length}</span>
                  <span className={styles.foldChevron} aria-hidden />
                </summary>
                <div className={styles.foldBody}>
                  <EntryList entries={g.entries} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          groups.map((g, gi) => (
            <section key={g.label ?? gi} className={styles.group}>
              {g.label && <h2 className={styles.groupLabel}>{g.label}</h2>}
              <EntryList entries={g.entries} />
            </section>
          ))
        )}

        <nav className={styles.pager} aria-label="其他分類">
          <Link href={partHref(prev.slug)}>
            <span>← 上一個</span>
            {prev.label}
          </Link>
          <Link href={partHref(next.slug)} className={styles.pagerNext}>
            <span>下一個 →</span>
            {next.label}
          </Link>
        </nav>
      </div>
    </main>
  );
}
