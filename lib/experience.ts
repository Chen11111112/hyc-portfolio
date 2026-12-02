// Content for /experience/[slug], built from about.md with the same grouping rules as the
// live /about page (music is split out of 興趣經歷, teaching includes 研習講師, etc.).

import { getAboutSections, getProjectExperience } from "@/lib/about";
import type { PartSlug } from "@/lib/parts";

export type Entry = {
  text: string;
  year?: string;
  href?: string;
  detail?: string;
  tags?: string[];
};

export type EntryGroup = { label?: string; entries: Entry[] };

export type ExperienceContent = {
  groups: EntryGroup[];
  /** Square posters in public/ (1800 × 1800). */
  photos: number[];
};

/** A standalone four-digit year; ROC years like the 115 in「115資訊月」don't match. */
const YEAR = /(?<!\d)(?:19|20)\d{2}(?!\d)/g;

/** "活動 | 2025", or a year written inline ("爵士樂社 創社社長 2026"). */
function entry(line: string): Entry {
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

const isMusic = (l: string) => /音樂|馬林巴|爵士|樂社|獨奏/.test(l);
const isSki = (l: string) => /滑雪|雪板|ski/i.test(l);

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
      detail: row.detail || undefined,
      tags: row.tech
        .split("、")
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }
  return groups;
}

export function getExperienceContent(slug: PartSlug): ExperienceContent {
  const sections = getAboutSections();
  const lines = (heading: string) => sections.find((s) => s.heading === heading)?.lines ?? [];
  const interests = lines("興趣經歷");

  switch (slug) {
    case "projects":
      return { groups: projectGroups(), photos: [] };
    case "competitions":
      return { groups: [{ entries: lines("競賽經歷").map(entry) }], photos: [11] };
    case "teaching":
      return {
        groups: [{ entries: [...lines("教學經歷"), ...lines("研習講師")].map(entry) }],
        photos: [2, 17, 21],
      };
    case "music":
      return { groups: [{ entries: interests.filter(isMusic).map(entry) }], photos: [13, 14] };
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
