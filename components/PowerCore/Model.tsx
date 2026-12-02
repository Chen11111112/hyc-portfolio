"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, type RootState, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { PART_LIFT, PARTS, type PartDef, type PartSlug } from "@/lib/parts";
import { applyLook, meshLookKey } from "./materials";

export const MODEL_URL = "/models/power_core.glb";
/** Self-hosted Draco decoder (copied from three/examples/jsm/libs/draco/gltf). */
const DRACO_PATH = "/draco/";

/** Brightness of the parts that are not in focus. */
const DIM_PARTS = 0.28;
const DIM_FRAME = 0.5;

type DimMat = { mat: THREE.MeshStandardMaterial; color: THREE.Color; emissive: number; env: number };

type PartRig = {
  def: PartDef;
  label: string;
  node: THREE.Object3D;
  base: THREE.Vector3;
  dir: THREE.Vector3;
  /** Label anchor, in the part node's local space (above the part). */
  labelAt: THREE.Vector3;
  /** Part centre and radius in world space, for the camera push-in. */
  center: THREE.Vector3;
  radius: number;
  mats: DimMat[];
  /** Invisible padded hover area at the part's rest pose (see restProxy). */
  proxy: THREE.Object3D;
  t: number;
  dim: number;
};

type Rig = {
  root: THREE.Object3D;
  offset: THREE.Vector3;
  size: THREE.Vector3;
  frame: THREE.Object3D | null;
  frameMats: DimMat[];
  frameDim: number;
  parts: PartRig[];
  spins: Partial<Record<"turbine" | "cam" | "crank" | "sun" | "carrier", THREE.Object3D>>;
  planets: THREE.Object3D[];
  /** Where the camera is currently looking. */
  look: THREE.Vector3;
  /** Part the DOM label is pinned to. */
  labelPart: PartRig | null;
  /** Environment map bound to the materials (see bindEnvironment). */
  envBound: THREE.Texture | null;
};

/** Give every mesh under `node` its own material copies so it can be dimmed on its own. */
function ownMaterials(node: THREE.Object3D): DimMat[] {
  // One copy per (material, mesh override) pair, so e.g. all 24 turbine blades share one.
  const copies = new Map<string, THREE.Material>();
  const out: DimMat[] = [];
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const override = meshLookKey(mesh.name);
    const swap = (m: THREE.Material) => {
      const key = `${m.uuid}|${override ?? ""}`;
      let c = copies.get(key);
      if (!c) {
        c = m.clone();
        applyLook(c, mesh.name);
        copies.set(key, c);
        const std = c as THREE.MeshStandardMaterial;
        if (std.color) out.push({ mat: std, color: std.color.clone(), emissive: std.emissiveIntensity ?? 1, env: std.envMapIntensity ?? 1 });
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return out;
}

const HIT_MAT = new THREE.MeshBasicMaterial();
const HIT_BOX = new THREE.BoxGeometry(1, 1, 1);
/** How far (model units) the hover area reaches past a part's surface. */
const HIT_PAD = 0.12;

/**
 * Invisible hover areas for a part: one padded box per mesh, oriented with that mesh, held at
 * the part's rest pose while it lifts.
 * - Padding: thin parts (shafts, struts, camshaft) trigger when the cursor is near them,
 *   not only on an exact hit.
 * - Rest pose: otherwise the lift moves the part out from under a cursor near its edge,
 *   the hover drops, the part sinks back… and it jitters. The hover area is the union of
 *   these boxes and the lifted meshes.
 */
function restProxy(node: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  group.name = `${node.name}_hit`;
  const toLocal = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const meshes: THREE.Mesh[] = [];
  node.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  for (const m of meshes) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    if (!bb) continue;
    bb.getCenter(center);
    bb.getSize(size);
    m.matrixWorld.decompose(pos, rot, scl);
    // Pad in model units, whatever the mesh's own scale.
    size.set(
      size.x + (2 * HIT_PAD) / Math.abs(scl.x || 1),
      size.y + (2 * HIT_PAD) / Math.abs(scl.y || 1),
      size.z + (2 * HIT_PAD) / Math.abs(scl.z || 1),
    );
    const hit = new THREE.Mesh(HIT_BOX, HIT_MAT);
    hit.userData.hitProxy = true;
    hit.visible = false;
    hit.matrixAutoUpdate = false;
    hit.matrix
      .multiplyMatrices(toLocal, m.matrixWorld)
      .multiply(new THREE.Matrix4().compose(center, new THREE.Quaternion(), size));
    group.add(hit);
  }
  node.add(group);
  return group;
}

/** Node of the part currently in focus (set every frame by step), for hitPriority's hysteresis. */
let stickyPart: THREE.Object3D | null = null;
/** Receives the hovered part from hitPriority (installed by the Model component). */
let hoverSink: ((part: THREE.Object3D | null) => void) | null = null;

function partOf(o: THREE.Object3D | null): THREE.Object3D | null {
  for (let n = o; n; n = n.parent) if (n.name.startsWith("part_")) return n;
  return null;
}

/**
 * Pointer hit priority (used as the Canvas events `filter`): the padded edge boxes must not steal
 * a part that is actually visible under the cursor. Without this, the gauge's and drive shaft's
 * padding covered the struts behind them, so 志工經歷 could not be hovered. So: if the nearest
 * real (non-padding) hit is a part, it goes first; otherwise (cursor on the base, or on nothing)
 * the padding in front of it counts, giving the edge tolerance.
 */
export function hitPriority(hits: THREE.Intersection[]): THREE.Intersection[] {
  // Hysteresis first: the part already in focus keeps it while the cursor is anywhere in its
  // area (rest-pose padding + lifted meshes), unless the base is in front. Otherwise rule 2 below
  // flip-flops: the lifted part uncovers another part, that one wins, the first sinks back over
  // it, wins again… and the selection jumps while the mouse moves.
  const frameAt = hits.findIndex((h) => !h.object.userData.hitProxy && !partOf(h.object));
  const reach = frameAt === -1 ? hits.length : frameAt;
  const ordered = (() => {
    if (stickyPart) {
      const j = hits.slice(0, reach).findIndex((h) => partOf(h.object) === stickyPart);
      if (j === 0) return hits;
      if (j > 0) return [hits[j], ...hits.slice(0, j), ...hits.slice(j + 1)];
    }
    const i = hits.findIndex((h) => !h.object.userData.hitProxy);
    if (i <= 0 || !partOf(hits[i].object)) return hits;
    return [hits[i], ...hits.slice(0, i), ...hits.slice(i + 1)];
  })();
  // Hover is decided here, from the winning hit of every pointer event — not from R3F's
  // pointerover/out, which (with stopPropagation and many meshes per part) fired a stray "out"
  // while moving inside one part, so the selection dropped and came back as the mouse moved.
  hoverSink?.(ordered[0] ? partOf(ordered[0].object) : null);
  return ordered;
}

function applyDim(mats: DimMat[], f: number) {
  for (const m of mats) {
    m.mat.color.copy(m.color).multiplyScalar(f);
    // Glow dims with f³, not f: at f = 0.28 the core (strength 8) would still be ~2.2 — above the
    // bloom threshold and tone-mapped to a flat yellow, like a sticker. f³ brings it to ~0.18,
    // a dark ember where the cone's own shading shows again.
    m.mat.emissiveIntensity = m.emissive * f * f * f;
    m.mat.envMapIntensity = m.env * f;
  }
}

/**
 * three.js ignores a material's envMapIntensity when it falls back to scene.environment, so the
 * reflections (most of a metal's look) wouldn't dim. Binding the map to each material fixes that.
 */
function bindEnvironment(rig: Rig, env: THREE.Texture | null) {
  if (!env || rig.envBound === env) return;
  rig.envBound = env;
  for (const m of [...rig.frameMats, ...rig.parts.flatMap((p) => p.mats)]) {
    m.mat.envMap = env;
    m.mat.needsUpdate = true;
  }
}

/** The pressure gauge read toy-like at full size; shrink it toward its foot so it stays planted. */
const GAUGE_SCALE = 0.78;

function shrinkGauge(root: THREE.Object3D) {
  const part = root.getObjectByName("part_certifications");
  if (!part) return;
  const gauge = part.children.filter((c) => c.name.startsWith("gauge_"));
  if (gauge.length === 0) return;
  const box = new THREE.Box3();
  for (const g of gauge) box.expandByObject(g);
  const foot = part.worldToLocal(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2));
  for (const g of gauge) {
    g.position.sub(foot).multiplyScalar(GAUGE_SCALE).add(foot);
    g.scale.multiplyScalar(GAUGE_SCALE);
  }
  root.updateMatrixWorld(true);
}

/**
 * The V-twin's exhaust legs (exh_*_b) stop 0.17 above the base plate, and the right pair hangs
 * past the plate's edge. Stretch each leg down along its own axis until it touches the plate,
 * then widen the base (plate, plinth, rails, bolts) if any leg still overhangs.
 * Both steps measure the geometry, so they do nothing once the Blender model is fixed.
 */
function seatEngineOnBase(root: THREE.Object3D) {
  const plate = root.getObjectByName("base_plate");
  if (!plate) return;
  const plateBox = new THREE.Box3().setFromObject(plate);
  const plateTop = plateBox.max.y;
  const legs: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && /^exh_[lr]\d_b$/.test(o.name)) legs.push(o as THREE.Mesh);
  });

  let reach = 0; // furthest |x| any leg reaches (outer surface)
  for (const leg of legs) {
    const geo = leg.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const size = bb.getSize(new THREE.Vector3());
    // The pipe's axis is its longest local dimension.
    const axis: "x" | "y" | "z" = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
    const c = bb.getCenter(new THREE.Vector3());
    const a = c.clone();
    const b = c.clone();
    a[axis] = bb.min[axis];
    b[axis] = bb.max[axis];
    leg.localToWorld(a);
    leg.localToWorld(b);
    const [top, bottom] = a.y > b.y ? [a, b] : [b, a];
    const radius = Math.min(...(["x", "y", "z"] as const).filter((k) => k !== axis).map((k) => size[k])) / 2;
    if (bottom.y - plateTop > 1e-3) {
      const newBottom = top.clone().lerp(bottom, (top.y - plateTop) / (top.y - bottom.y));
      leg.scale[axis] *= newBottom.distanceTo(top) / bottom.distanceTo(top);
      const mid = top.clone().add(newBottom).multiplyScalar(0.5);
      leg.position.copy(leg.parent ? leg.parent.worldToLocal(mid) : mid);
      leg.updateMatrixWorld(true);
      bottom.copy(newBottom);
    }
    reach = Math.max(reach, Math.abs(bottom.x) + radius, Math.abs(top.x) + radius);
  }

  const plateHalf = (plateBox.max.x - plateBox.min.x) / 2;
  const need = reach + 0.14; // leave a lip of plate around the feet
  if (need <= plateHalf) return;
  const k = need / plateHalf;
  const frame = root.getObjectByName("frame");
  frame?.traverse((o) => {
    if (/^base_(plate|plinth|rail_\d)$/.test(o.name)) o.scale.x *= k;
    else if (/^base_bolt_\d+$/.test(o.name)) o.position.x *= k;
  });
  root.updateMatrixWorld(true);
}

function buildRig(source: THREE.Object3D): Rig {
  const root = source.clone(true);
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Glass would cast a solid shadow; everything else casts and receives the key light's shadow.
    const transparent = [mesh.material].flat().some((m) => m.transparent);
    mesh.castShadow = !transparent;
    mesh.receiveShadow = true;
  });
  shrinkGauge(root);
  seatEngineOnBase(root);

  // Sit the machine on y = 0, centred on x / z.
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const offset = new THREE.Vector3(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);

  const parts: PartRig[] = [];
  for (const def of PARTS) {
    const node = root.getObjectByName(def.node);
    if (!node) continue;
    const pb = new THREE.Box3().setFromObject(node);
    const center = pb.getCenter(new THREE.Vector3());
    const top = new THREE.Vector3(center.x, pb.max.y + 0.22, center.z);
    const mats = ownMaterials(node);
    parts.push({
      def,
      label: (node.userData?.label as string) || def.label,
      node,
      base: node.position.clone(),
      dir: new THREE.Vector3(...def.lift).normalize(),
      // Parts are only translated (no rotation / scale), so local = model space − position.
      labelAt: top.sub(node.position),
      center: center.add(offset),
      radius: pb.getSize(new THREE.Vector3()).length() / 2,
      mats,
      proxy: restProxy(node),
      t: 0,
      dim: 1,
    });
  }

  const frame = root.getObjectByName("frame") ?? null;
  const get = (n: string) => root.getObjectByName(n) ?? undefined;
  const carrier = get("spin_carrier");

  return {
    root,
    offset,
    size,
    frame,
    frameMats: frame ? ownMaterials(frame) : [],
    frameDim: 1,
    parts,
    spins: {
      turbine: get("spin_turbine"),
      cam: get("spin_cam"),
      crank: get("spin_crank"),
      sun: get("spin_sun"),
      carrier,
    },
    planets: carrier ? carrier.children.filter((c) => /^planet_\d+$/.test(c.name)) : [],
    look: new THREE.Vector3(0, size.y * 0.45, 0),
    labelPart: null,
    envBound: null,
  };
}

const Z = new THREE.Vector3(0, 0, 1);
const spinQ = new THREE.Quaternion();
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const labelPos = new THREE.Vector3();
// Low three-quarter view: parts overlap in depth instead of reading as a kit laid out on a tray.
const VIEW_DIR = new THREE.Vector3(0.42, 0.16, 1).normalize();
const FOCUS_DIR = new THREE.Vector3(0.2, 0.18, 1).normalize();

export type ModelProps = {
  active: PartSlug | null;
  launching: PartSlug | null;
  /** DOM label (outside the canvas) that is moved to sit above the active part. */
  labelRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
  onHover: (slug: PartSlug | null) => void;
  onTap: (slug: PartSlug, touch: boolean) => void;
  onMiss: () => void;
};

type StepOpts = Pick<ModelProps, "active" | "launching" | "reducedMotion"> & { label: HTMLDivElement | null };

/** Per-frame animation; kept outside the component so it can mutate the three.js rig freely. */
function step(rig: Rig, rawDt: number, state: RootState, opts: StepOpts) {
  const { camera, size: viewport, pointer } = state;
  bindEnvironment(rig, state.scene.environment);
  stickyPart = rig.parts.find((p) => p.def.slug === opts.active)?.node ?? null;
  const dt = Math.min(rawDt, 0.05);
  const { active, launching, reducedMotion, label } = opts;
  const k = 1 - Math.exp(-dt * 9);

  // Idle: spin the rotating assemblies.
  if (!reducedMotion) {
    const { turbine, cam, crank, sun, carrier } = rig.spins;
    if (turbine) turbine.rotation.z -= dt * 2.2;
    if (cam) cam.rotation.x += dt * 0.9;
    if (crank) crank.rotation.z += dt * 1.8;
    if (sun) sun.rotation.z += dt * 1.2;
    if (carrier) carrier.rotation.z += dt * 0.32;
    spinQ.setFromAxisAngle(Z, -dt * 1.1);
    for (const p of rig.planets) p.quaternion.premultiply(spinQ);
  }

  // Lift + dim.
  for (const p of rig.parts) {
    const on = active === p.def.slug;
    p.t += ((on ? PART_LIFT : 0) - p.t) * k;
    p.node.position.copy(p.base).addScaledVector(p.dir, p.t);
    p.proxy.position.copy(p.dir).multiplyScalar(-p.t);
    const goal = active && !on ? DIM_PARTS : 1;
    if (Math.abs(goal - p.dim) > 1e-3) {
      p.dim += (goal - p.dim) * k;
      applyDim(p.mats, p.dim);
    }
  }
  const frameGoal = active ? DIM_FRAME : 1;
  if (Math.abs(frameGoal - rig.frameDim) > 1e-3) {
    rig.frameDim += (frameGoal - rig.frameDim) * k;
    applyDim(rig.frameMats, rig.frameDim);
  }

  // Camera: overview framed to the viewport, or push in on the launching part.
  const persp = camera as THREE.PerspectiveCamera;
  const target = launching ? rig.parts.find((p) => p.def.slug === launching) : undefined;
  if (target) {
    lookGoal.copy(target.center);
    camGoal.copy(target.center).addScaledVector(FOCUS_DIR, target.radius * 2.2 + 0.9);
  } else {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    const aspect = viewport.width / Math.max(viewport.height, 1);
    const halfW = rig.size.x / 2 + (aspect < 0.8 ? 0.05 : 0.15);
    // Extra headroom on top: the camshaft lifts up and its label sits above it.
    const halfH = rig.size.y / 2 + 0.95;
    const dist = Math.max(halfH / tanHalf, halfW / (tanHalf * aspect)) + rig.size.z / 2;
    // Portrait: aim lower so the machine sits above the button bar.
    // Aim below centre so the machine sits higher, clear of the button bar.
    lookGoal.set(0, rig.size.y * (aspect < 0.8 ? 0.12 : 0.38), 0);
    const yaw = reducedMotion ? 0 : pointer.x * 0.035;
    const pitch = reducedMotion ? 0 : pointer.y * 0.015;
    camGoal
      .copy(VIEW_DIR)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
      .add(new THREE.Vector3(0, pitch, 0))
      .normalize()
      .multiplyScalar(dist)
      .add(lookGoal);
  }
  const ck = reducedMotion ? 1 : 1 - Math.exp(-dt * (target ? 3.2 : 4));
  camera.position.lerp(camGoal, ck);
  rig.look.lerp(lookGoal, ck);
  camera.lookAt(rig.look);

  // Pin the DOM label above the active part (keeps its last spot while it fades out).
  const shown = active ? rig.parts.find((p) => p.def.slug === active) : undefined;
  if (shown) rig.labelPart = shown;
  if (label && rig.labelPart) {
    rig.labelPart.node.localToWorld(labelPos.copy(rig.labelPart.labelAt)).project(camera);
    // Keep the label (anchored at its bottom centre, ~90 × 70 px) inside the viewport.
    const x = THREE.MathUtils.clamp(((labelPos.x + 1) / 2) * viewport.width, 70, viewport.width - 70);
    const y = THREE.MathUtils.clamp(((1 - labelPos.y) / 2) * viewport.height, 84, viewport.height - 8);
    label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }
}

export default function Model({ active, launching, labelRef, reducedMotion, onHover, onTap, onMiss }: ModelProps) {
  const { scene } = useGLTF(MODEL_URL, DRACO_PATH);
  const rig = useMemo(() => buildRig(scene), [scene]);
  const lastPointer = useRef("mouse");
  const onHoverRef = useRef(onHover);

  useEffect(() => {
    onHoverRef.current = onHover;
  }, [onHover]);

  useEffect(() => {
    // Capture phase: runs before R3F's own listener, so the type is known when hitPriority reports.
    const track = (e: PointerEvent) => {
      lastPointer.current = e.pointerType;
    };
    window.addEventListener("pointermove", track, true);
    window.addEventListener("pointerdown", track, true);
    hoverSink = (node) => {
      if (lastPointer.current === "touch") return; // touch uses tap-to-arm instead of hover
      onHoverRef.current(rig.parts.find((p) => p.node === node)?.def.slug ?? null);
    };
    return () => {
      window.removeEventListener("pointermove", track, true);
      window.removeEventListener("pointerdown", track, true);
      hoverSink = null;
    };
  }, [rig]);

  useFrame((state, dt) => step(rig, dt, state, { active, launching, reducedMotion, label: labelRef.current }));

  const stop = (e: ThreeEvent<PointerEvent>) => e.stopPropagation();

  return (
    <group position={rig.offset}>
      {rig.frame && (
        // The base isn't clickable, but it blocks parts behind it.
        <primitive
          object={rig.frame}
          onPointerOver={stop}
          onPointerMove={stop}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onMiss();
          }}
        />
      )}
      {rig.parts.map((p) => {
        return (
          <primitive
            key={p.def.slug}
            object={p.node}
            // Needed so R3F raycasts the part on pointer moves; hover itself comes from hitPriority.
            onPointerMove={stop}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onTap(p.def.slug, lastPointer.current === "touch");
            }}
          />
        );
      })}
    </group>
  );
}

useGLTF.preload(MODEL_URL, DRACO_PATH);
