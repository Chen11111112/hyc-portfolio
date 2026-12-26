// Content for /experience/[slug], built from about.md with the same grouping rules as the
// live /about page (music is split out of 興趣經歷, teaching includes 研習講師, etc.).

import { getAboutSections, getProjectExperience } from "@/lib/about";
import type { PartSlug } from "@/lib/parts";

export type Entry = {
  text: string;
  year?: string;
  href?: string;
  /** Short badge, e.g. why a project has no link. */
  note?: string;
  detail?: string;
  tags?: string[];
};

export type EntryGroup = { label?: string; entries: Entry[] };

export type ExternalLink = { label: string; caption: string; href: string };

export type ExperienceContent = {
  groups: EntryGroup[];
  /** Show the groups as an accordion (one open at a time) instead of a flat list. */
  accordion?: boolean;
  /** Call-to-action buttons under the page title. */
  links?: ExternalLink[];
  /** A number is one of the square posters in public/ (/{n}.png, 1800 × 1800). */
  photos: (number | Photo)[];
};

export type Photo = { src: string; width: number; height: number; alt: string };

/** 2027 寒假研習營 poster (A4 portrait). */
const ML_POSTER: Photo = {
  src: "/teaching-ml-2027.jpg",
  width: 1400,
  height: 1400,
  alt: "機器學習 × 資管專題 研習海報",
};

/** A standalone four-digit year; ROC years like the 115 in「115資訊月」don't match. */
const YEAR = /(?<!\d)(?:19|20)\d{2}(?!\d)/g;

/**
 * Entries in about.md (teaching, etc.) that link somewhere, keyed by their text — or by
 * "text | year" when the same title appears in more than one year.
 */
const ENTRY_LINKS: Record<string, string> = {
  "機器學習 × 資管專題 研習": "https://imd.ntub.edu.tw/p/406-1043-121584,r1.php?Lang=zh-tw",
  "前端實習工程師課程": "https://nextjs.hychen.space/",
  "打造個人 Agent 協作 Next.js 全端專案 研習": "https://imd.ntub.edu.tw/p/406-1043-118237,r5.php?Lang=zh-tw",
  "專題實作研習營": "https://imd.ntub.edu.tw/p/404-1043-115141.php?Lang=zh-tw",
  "React 前端框架基礎 課程 | 2026": "https://gitlab.com/115-react-basic-course",
};

/** "活動 | 2025", or a year written inline ("爵士樂社 創社社長 2026"). */
function entry(line: string): Entry {
  // about.md is pasted from elsewhere and has non-breaking spaces; normalise them so lookups match.
  const parsed = parseEntry(line.replace(/\u00a0/g, " "));
  const href = ENTRY_LINKS[`${parsed.text} | ${parsed.year}`] ?? ENTRY_LINKS[parsed.text];
  return href ? { ...parsed, href } : parsed;
}

function parseEntry(line: string): Entry {
  const [head, tail] = line.split(/\s*\|\s*/);
  if (tail?.trim()) return { text: head.trim(), year: tail.trim() };
  const years = [...head.matchAll(YEAR)];
  const last = years[years.length - 1];
  if (!last || last.index === undefined) return { text: head.trim() };
  const text = (head.slice(0, last.index) + head.slice(last.index + last[0].length))
    .replace(/\s{2,}/g, " ")
    .trim();
  return { text, year: last[0] };
}

/** Internal systems that can't be linked publicly: every project of these organisations, plus single projects. */
const INTERNAL_ORGS = new Set(["臺北榮民總醫院"]);
const INTERNAL_PROJECTS = new Set(["商業智慧研究中心 - 後臺管理系統"]);

const LINKS = {
  github: { label: "GitHub", caption: "github.com/Chen11111112", href: "https://github.com/Chen11111112" },
  gitlab: { label: "GitLab", caption: "gitlab.com/HyCyu", href: "https://gitlab.com/HyCyu" },
  youtube: { label: "YouTube 頻道", caption: "@Hy.C", href: "https://www.youtube.com/@Hy.C" },
  ebook: { label: "電子書 Reading Room", caption: "course.hychen.space", href: "https://course.hychen.space/" },
  articles: { label: "技術文章", caption: "hyc.eshachem.com/program", href: "https://hyc.eshachem.com/program/" },
} satisfies Record<string, ExternalLink>;

/** Public profiles and sites that are the same person (schema.org sameAs, llms.txt). */
export const PROFILE_URLS = [
  LINKS.github.href,
  LINKS.gitlab.href,
  LINKS.youtube.href,
  "https://hyc.eshachem.com/",
  LINKS.ebook.href,
];

/** Alt text of the numbered posters in public/. */
export const POSTER_ALT: Record<number, string> = {
  2: "「打造個人 Agent 協作 Next.js 全端專案」研習海報",
  11: "程式競賽現場實作",
  12: "i-Taiwan 華碩數位志工計畫分享",
  13: "馬林巴獨奏競賽演出",
  14: "北商爵士樂社創社社長演奏爵士鼓",
  15: "CSIA 一級雙板滑雪教練證照，雪場合照",
  16: "KiWi BiRD「e起來FuN聊」志工活動",
  17: "「專題實作研習營」課表海報與上課情形",
  21: "「React 基礎，使用 Next.js」課程海報",
};

const isMusic = (l: string) => /音樂|馬林巴|爵士|樂社|獨奏/.test(l);
const isSki = (l: string) => /滑雪|雪板|ski/i.test(l);

/** Top-to-bottom order of the project accordion; an organisation not listed here goes last. */
const ORG_ORDER = ["臺北榮民總醫院", "HyC Studio", "個人作品集", "國立臺北商業大學"];

function projectGroups(): EntryGroup[] {
  const groups: EntryGroup[] = [];
  let org = "";
  for (const row of getProjectExperience()) {
    if (row.org.trim()) org = row.org.trim();
    let group = groups.find((g) => g.label === org);
    if (!group) {
      group = { label: org, entries: [] };
      groups.push(group);
    }
    group.entries.push({
      text: row.name,
      href: row.href,
      year: row.year,
      note: INTERNAL_ORGS.has(org) || INTERNAL_PROJECTS.has(row.name) ? "內部系統，不對外公開" : undefined,
      detail: row.detail || undefined,
      tags: row.tech
        .split("、")
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }
  const rank = (g: EntryGroup) => {
    const i = ORG_ORDER.indexOf(g.label ?? "");
    return i === -1 ? ORG_ORDER.length : i;
  };
  return groups.sort((a, b) => rank(a) - rank(b));
}

export function getExperienceContent(slug: PartSlug): ExperienceContent {
  const sections = getAboutSections();
  const lines = (heading: string) => sections.find((s) => s.heading === heading)?.lines ?? [];
  const interests = lines("興趣經歷");

  switch (slug) {
    case "projects":
      return { groups: projectGroups(), accordion: true, photos: [], links: [LINKS.github, LINKS.gitlab] };
    case "competitions":
      return { groups: [{ entries: lines("競賽經歷").map(entry) }], photos: [11] };
    case "teaching":
      return {
        groups: [{ entries: [...lines("教學經歷"), ...lines("研習講師")].map(entry) }],
        photos: [ML_POSTER, 2, 17, 21],
        links: [LINKS.ebook, LINKS.articles],
      };
    case "music":
      return { groups: [{ entries: interests.filter(isMusic).map(entry) }], photos: [13, 14], links: [LINKS.youtube] };
    case "volunteer":
      return { groups: [{ entries: lines("志工經歷").map(entry) }], photos: [12, 16] };
    case "hobby": {
      // 興趣經歷 has no ski line yet; the CSIA instructor licence is the ski story so far.
      const all = sections.flatMap((s) => s.lines);
      const ski = [...new Set([...interests, ...all].filter(isSki))];
      return {
        groups: [
          { label: "滑雪", entries: ski.map(entry) },
          { label: "其他", entries: interests.filter((l) => !isMusic(l) && !isSki(l)).map(entry) },
        ],
        photos: [15],
      };
    }
    case "certifications":
      return {
        groups: [
          { label: "專業證照", entries: lines("專業證照").map(entry) },
          { label: "基礎證照", entries: lines("基礎證照").map(entry) },
        ],
        photos: [],
      };
  }
}
