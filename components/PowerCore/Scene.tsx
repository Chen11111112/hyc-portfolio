"use client";

import { ContactShadows, Environment, Grid, Lightformer, useProgress } from "@react-three/drei";
import { Canvas, events as createPointerEvents } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useMemo } from "react";
import * as THREE from "three";
import Loader from "./Loader";
import Model, { hitPriority, type ModelProps } from "./Model";
import styles from "./PowerCore.module.scss";

const BG = "#0a0b0d";
/** Model-space heights (the machine sits on y = 0): turbine core centre, top of the base plate. */
const CORE_Y = 2.06;
const PLATE_TOP = 0.38;

/** Radial alpha ramp: opaque in the middle, fading to nothing — no visible floor edge. */
function makeFloorFade() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "#fff");
  r.addColorStop(0.45, "#bbb");
  r.addColorStop(1, "#000");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** A dark floor that catches the key light as a soft pool, so the machine sits on something. */
function Floor() {
  const fade = useMemo(() => makeFloorFade(), []);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
      <circleGeometry args={[16, 64]} />
      <meshStandardMaterial color="#141518" roughness={0.9} metalness={0} alphaMap={fade} transparent depthWrite={false} />
    </mesh>
  );
}

function SceneLoader() {
  const { progress, active } = useProgress();
  return <Loader progress={progress} done={!active && progress >= 100} />;
}

export default function Scene(props: ModelProps) {
  return (
    <>
      <Canvas
        className={styles.canvas}
        dpr={[1, 2]}
        shadows="soft"
        camera={{ fov: 30, near: 0.1, far: 80, position: [3, 5, 22] }}
        // Tone mapping happens in the <ToneMapping> effect: EffectComposer forces the renderer's off.
        gl={{ antialias: true, toneMappingExposure: 1 }}
        onPointerMissed={props.onMiss}
        events={(store) => ({ ...createPointerEvents(store), filter: hitPriority })}
      >
        <color attach="background" args={[BG]} />

        {/* Metals get their look from reflections, so most light comes from the studio environment;
            direct lights only add a key highlight and the core's warm spill. */}
        <ambientLight intensity={0.02} />
        {/* Key light, the only shadow caster: parts throw real shadows onto each other and the base. */}
        <spotLight
          position={[5, 11, 8]}
          angle={0.42}
          penumbra={1}
          intensity={270}
          decay={2}
          color="#fff1e0"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-near={6}
          shadow-camera-far={28}
        />
        {/* The core's glow lighting its neighbours. It sits just behind the blade plane, so the
            blades (facing the camera) aren't blown out, while the gearbox, cylinders, camshaft
            and base faces that turn toward the core pick up warm light. */}
        <pointLight position={[0, CORE_Y, -0.15]} intensity={38} decay={2} color="#ff7426" />
        <pointLight position={[0, CORE_Y - 1.2, 1.4]} intensity={5} distance={4} decay={2} color="#ff8a3d" />
        {/* Cool rim light from behind and above, raking toward the camera: traces a crisp edge along
            the brackets, gearbox ring and base edges. */}
        <directionalLight position={[-2, 7, -9]} intensity={0.55} color="#cfe0ff" />

        <Suspense fallback={null}>
          <Model {...props} />
          {/* A dim studio instead of a black void: grey walls give metals continuous gradients,
              tall strip lights give cylinders their long specular streaks. */}
          <Environment resolution={512} frames={1} environmentIntensity={0.75}>
            {/* Slightly warm overall so the reflections sit in the same world as the core's glow. */}
            <color attach="background" args={["#111113"]} />
            {/* Top key strip: long horizontal highlights along shafts and housings. */}
            <Lightformer form="rect" intensity={2.2} position={[0, 8, 1]} scale={[12, 7, 1]} color="#fff3e6" />
            <Lightformer form="rect" intensity={2} position={[-7, 2.5, 4]} scale={[1.4, 9, 1]} color="#f1f1f4" />
            {/* Left cool panel: lifts the gearbox's outer ring out of the dark. */}
            <Lightformer form="rect" intensity={0.8} position={[-6, 2, 3]} scale={[4, 4, 1]} color="#dbeafe" />
            {/* Right-rear rim strip: polishes the dark tower bracket and the V-twin's edges. */}
            <Lightformer form="rect" intensity={2.5} position={[6, 3, -4]} scale={[5, 5, 1]} color="#fff7ed" />
            <Lightformer form="rect" intensity={2.4} position={[7, 2.5, 4]} scale={[1.4, 9, 1]} color="#ffe2c2" />
            <Lightformer form="rect" intensity={1.4} position={[0, 3, -8]} scale={[14, 2.5, 1]} />
            <Lightformer form="rect" intensity={0.6} position={[0, 2, 9]} scale={[14, 5, 1]} color="#ffeedd" />
            <Lightformer form="rect" intensity={0.3} position={[0, -4, 0]} scale={[14, 14, 1]} color="#b9a28a" />
            {/* Faint warm band in front: metals facing the viewer catch a hint of the core's colour. */}
            <Lightformer form="rect" intensity={0.9} position={[0, 0.5, 7]} scale={[6, 1.2, 1]} color="#ff7a30" />
          </Environment>
        </Suspense>

        {/* A dark floor that catches the key light as a soft pool, so the machine sits on something. */}
        <Floor />
        <ContactShadows position={[0, 0.002, 0]} scale={16} far={5} blur={2.2} opacity={0.8} resolution={1024} color="#000000" />
        {/* Contact shadows on the base plate itself: darkening under every part where it meets the base. */}
        <ContactShadows
          position={[0, PLATE_TOP + 0.003, 0]}
          scale={[9.2, 3.1]}
          far={1.6}
          blur={1.4}
          opacity={0.9}
          resolution={512}
          color="#000000"
        />
        <Grid
          position={[0, -0.004, 0]}
          args={[40, 40]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor="#1a1d22"
          sectionSize={2.5}
          sectionThickness={1}
          sectionColor="#2a2f37"
          fadeDistance={26}
          fadeStrength={2.2}
          infiniteGrid
        />

        <EffectComposer>
          {/* Threshold above 1 so only the emissive core blooms, not specular highlights. */}
          <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.25} intensity={1.1} radius={0.8} />
          <Vignette offset={0.25} darkness={0.7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
      <SceneLoader />
    </>
  );
}
