"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, type RootState, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { PART_LIFT, PARTS, type PartDef, type PartSlug } from "@/lib/parts";

export const MODEL_URL = "/models/power_core.glb";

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
};

/** Give every mesh under `node` its own material copies so it can be dimmed on its own. */
function ownMaterials(node: THREE.Object3D): DimMat[] {
  const copies = new Map<THREE.Material, THREE.Material>();
  const out: DimMat[] = [];
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (m: THREE.Material) => {
      let c = copies.get(m);
      if (!c) {
        c = m.clone();
        copies.set(m, c);
        const std = c as THREE.MeshStandardMaterial;
        if (std.color) out.push({ mat: std, color: std.color.clone(), emissive: std.emissiveIntensity ?? 1, env: std.envMapIntensity ?? 1 });
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return out;
}

function applyDim(mats: DimMat[], f: number) {
  for (const m of mats) {
    m.mat.color.copy(m.color).multiplyScalar(f);
    m.mat.emissiveIntensity = m.emissive * f;
    m.mat.envMapIntensity = m.env * f;
  }
}

function buildRig(source: THREE.Object3D): Rig {
  const root = source.clone(true);
  root.updateMatrixWorld(true);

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
      mats: ownMaterials(node),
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
  };
}

const Z = new THREE.Vector3(0, 0, 1);
const spinQ = new THREE.Quaternion();
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const labelPos = new THREE.Vector3();
const VIEW_DIR = new THREE.Vector3(0.2, 0.3, 1).normalize();
const FOCUS_DIR = new THREE.Vector3(0.12, 0.22, 1).normalize();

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
    const halfW = rig.size.x / 2 + (aspect < 0.8 ? 0.1 : 0.5);
    const halfH = rig.size.y / 2 + 0.9;
    const dist = Math.max(halfH / tanHalf, halfW / (tanHalf * aspect)) + rig.size.z / 2;
    // Portrait: aim lower so the machine sits above the button bar.
    lookGoal.set(0, rig.size.y * 0.45 - (aspect < 0.8 ? rig.size.y * 0.35 : 0), 0);
    const yaw = reducedMotion ? 0 : pointer.x * 0.1;
    const pitch = reducedMotion ? 0 : pointer.y * 0.05;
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
    const x = ((labelPos.x + 1) / 2) * viewport.width;
    const y = ((1 - labelPos.y) / 2) * viewport.height;
    label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }
}

export default function Model({ active, launching, labelRef, reducedMotion, onHover, onTap, onMiss }: ModelProps) {
  const { scene } = useGLTF(MODEL_URL);
  const rig = useMemo(() => buildRig(scene), [scene]);
  const lastPointer = useRef("mouse");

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
            onPointerDown={(e: ThreeEvent<PointerEvent>) => {
              lastPointer.current = e.pointerType;
            }}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              if (e.pointerType !== "touch") onHover(p.def.slug);
            }}
            onPointerOut={(e: ThreeEvent<PointerEvent>) => {
              if (e.pointerType !== "touch") onHover(null);
            }}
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

useGLTF.preload(MODEL_URL);
