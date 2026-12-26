// Descriptions and structured data for search engines and AI assistants. Everything here is derived
// from about.md through getExperienceContent(), so it never claims more than the pages show.

import { getExperienceContent, PROFILE_URLS, type Entry } from "@/lib/experience";
import { PARTS, partHref, type PartDef, type PartSlug } from "@/lib/parts";
import { PERSON_NAME, SHARE_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;

const entriesOf = (slug: PartSlug): Entry[] => getExperienceContent(slug).groups.flatMap((g) => g.entries);

/** "Next.js（app router)" → "Next.js" */
const techName = (tag: string) => tag.replace(/[（(].*$/, "").trim();

/** Technologies used across the projects, most used first. */
function technologies(): string[] {
  const counts = new Map<string, number>();
  for (const e of entriesOf("projects"))
    for (const t of new Set((e.tags ?? []).map(techName))) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

export function partDescription(part: PartDef): string {
  const { groups } = getExperienceContent(part.slug);
  const entries = groups.flatMap((g) => g.entries);
  if (part.slug === "projects") {
    const orgs = groups.map((g) => g.label).join("、");
    return `${PERSON_NAME}（Hy.C）的 ${entries.length} 項專案經歷，涵蓋${orgs}，使用 ${technologies().slice(0, 5).join("、")} 等技術。`;
  }
  // Certificates carry their English name after a comma; the Chinese half is enough here.
  const names = [...new Set(entries.map((e) => e.text.split(",")[0].trim()))];
  const shown = names.slice(0, 4).join("、");
  return `${PERSON_NAME}（Hy.C）的${part.label}：${shown}${names.length > 4 ? `等 ${entries.length} 項` : ""}。`;
}

function awards(): string[] {
  return (["competitions", "music", "volunteer", "hobby"] as const)
    .flatMap(entriesOf)
    .filter((e) => /第.名|特優|佳作/.test(e.text))
    .map((e) => (e.year ? `${e.text}（${e.year}）` : e.text));
}

/** Person + WebSite, on every page. */
export function siteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": PERSON_ID,
        name: PERSON_NAME,
        alternateName: ["Hy.C", "HyC", "HYC", "陳毓", "Hy C"],
        url: SITE_URL,
        image: `${SITE_URL}${SHARE_IMAGE}`,
        jobTitle: "全端工程師",
        description: SITE_DESCRIPTION,
        sameAs: PROFILE_URLS,
        knowsAbout: ["全端開發", ...technologies()],
        hasCredential: entriesOf("certifications").map((e) => ({
          "@type": "EducationalOccupationalCredential",
          name: e.text,
        })),
        award: awards(),
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: `${SITE_NAME} ${PERSON_NAME}`,
        alternateName: ["Hy.C", "HyC", "HYC", "陳泓毓", "陳毓"],
        description: SITE_DESCRIPTION,
        inLanguage: "zh-Hant",
        publisher: { "@id": PERSON_ID },
      },
    ],
  };
}

export function homeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${SITE_URL}/#profile`,
    url: SITE_URL,
    name: SITE_TITLE,
    inLanguage: "zh-Hant",
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: { "@id": PERSON_ID },
  };
}

export function partJsonLd(part: PartDef) {
  const url = `${SITE_URL}${partHref(part.slug)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#page`,
        url,
        name: `${PERSON_NAME}的${part.label}`,
        description: partDescription(part),
        inLanguage: "zh-Hant",
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": PERSON_ID },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: entriesOf(part.slug).map((e, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: e.year ? `${e.text}（${e.year}）` : e.text,
            ...(e.href && { url: e.href }),
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首頁", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: part.label, item: url },
        ],
      },
    ],
  };
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/** /llms.txt: the whole site as Markdown (https://llmstxt.org). */
export function llmsTxt(): string {
  const out = [`# ${SITE_NAME} ${PERSON_NAME}`, "", `> ${SITE_DESCRIPTION}`, ""];
  out.push(`- 姓名：${PERSON_NAME}（又稱 陳毓、Hy.C、HyC）`, "- 職稱：全端工程師", `- 網站：${SITE_URL}`);
  out.push(...PROFILE_URLS.map((u) => `- 其他連結：${u}`), "");
  for (const part of PARTS) {
    out.push(`## [${part.label}](${SITE_URL}${partHref(part.slug)})`, "", partDescription(part), "");
    for (const g of getExperienceContent(part.slug).groups) {
      if (g.label) out.push(`### ${g.label}`, "");
      for (const e of g.entries) {
        const extra = [e.year, e.detail, e.tags?.join("、"), e.note].filter(Boolean).join("；");
        out.push(`- ${e.href ? `[${e.text}](${e.href})` : e.text}${extra ? `：${extra}` : ""}`);
      }
      out.push("");
    }
  }
  return out.join("\n");
}
