export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://hychen.space"
).replace(/\/$/, "");

export const SHARE_IMAGE = "/lockup-horizontal-black-1600.png";
export const SHARE_IMAGE_WIDTH = 1200;
export const SHARE_IMAGE_HEIGHT = 630;
export const SHARE_IMAGE_ALT = "Hy.C 陳泓毓";

export const SITE_NAME = "Hy.C";
export const PERSON_NAME = "陳泓毓";

export const SITE_TITLE = "Hy.C 陳泓毓 | 作品集&經歷";
export const SITE_DESCRIPTION =
  "陳泓毓（陳毓）的個人作品集與經歷：全端開發、Next.js、AI / LLM 應用與系統專案。";

/** Shared Open Graph fields. A page's `openGraph` replaces the layout's, so each page spreads this in. */
export const OPEN_GRAPH = {
  type: "website" as const,
  locale: "zh_TW",
  siteName: `${SITE_NAME} ${PERSON_NAME}`,
  images: [
    { url: SHARE_IMAGE, width: SHARE_IMAGE_WIDTH, height: SHARE_IMAGE_HEIGHT, alt: SHARE_IMAGE_ALT, type: "image/png" },
  ],
};

export const SITE_KEYWORDS = [
  "陳泓毓",
  "陳毓",
  "Hy.C",
  "HyC",
  "HYC",
  "hyc",
  "Hy C",
  "Hy.C 陳泓毓",
  "陳泓毓 作品集",
  "全端工程師",
  "Next.js",
  "Portfolio",
];
