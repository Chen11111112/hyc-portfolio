// The seven clickable components of the Power Core model (public/models/power_core.glb).
// Shared by the 3D homepage, its fallback buttons and the /experience/[slug] routes.

export const PART_SLUGS = [
  "projects",
  "competitions",
  "teaching",
  "music",
  "volunteer",
  "hobby",
  "certifications",
] as const;

export type PartSlug = (typeof PART_SLUGS)[number];

export type PartDef = {
  slug: PartSlug;
  /** Top-level node name in the GLB. */
  node: `part_${PartSlug}`;
  /** Chinese label (also stored in the node's userData.label). */
  label: string;
  en: string;
  /** Model component the experience lives in — shown as a caption. */
  component: string;
  /**
   * Direction the part lifts out of the machine on hover (model space, Y-up, +Z toward the viewer).
   * Set by hand: "away from the model centre" fails for parts that sit at the centre (volunteer).
   */
  lift: [number, number, number];
};

export const PARTS: PartDef[] = [
  { slug: "projects", node: "part_projects", label: "專案經歷", en: "Projects", component: "Turbine Core", lift: [0, 0.15, 1] },
  { slug: "competitions", node: "part_competitions", label: "競賽經歷", en: "Competitions", component: "V-Twin Engine", lift: [1, 0.25, 0.45] },
  { slug: "teaching", node: "part_teaching", label: "教學經歷", en: "Teaching", component: "Planetary Gearbox", lift: [-1, 0.25, 0.45] },
  { slug: "music", node: "part_music", label: "音樂經歷", en: "Music", component: "Camshaft & Followers", lift: [0, 1, 0.35] },
  { slug: "volunteer", node: "part_volunteer", label: "志工經歷", en: "Volunteer", component: "Hydraulic Struts", lift: [0, 0.55, 1] },
  { slug: "hobby", node: "part_hobby", label: "興趣經歷", en: "Interests", component: "Drive Shaft", lift: [0.35, 0.5, 1] },
  { slug: "certifications", node: "part_certifications", label: "證照", en: "Certifications", component: "Gauge & Nameplate", lift: [-0.2, 0.35, 1] },
];

/** How far (model units) a part lifts out on hover. */
export const PART_LIFT = 0.4;

export function getPart(slug: string): PartDef | undefined {
  return PARTS.find((p) => p.slug === slug);
}

export function partHref(slug: PartSlug): `/experience/${PartSlug}` {
  return `/experience/${slug}`;
}
