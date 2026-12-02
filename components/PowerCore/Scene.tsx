"use client";

import { ContactShadows, Environment, Grid, Lightformer, useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";
import * as THREE from "three";
import Loader from "./Loader";
import Model, { type ModelProps } from "./Model";
import styles from "./PowerCore.module.scss";

const BG = "#0a0b0d";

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
        camera={{ fov: 30, near: 0.1, far: 80, position: [3, 5, 22] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        onPointerMissed={props.onMiss}
      >
        <color attach="background" args={[BG]} />

        <ambientLight intensity={0.35} />
        <spotLight position={[5, 11, 8]} angle={0.5} penumbra={0.9} intensity={520} decay={2} color="#fff4e6" />
        <directionalLight position={[-6, 4, 3]} intensity={1.4} color="#9fb2d4" />
        <directionalLight position={[2, 3, 8]} intensity={0.9} color="#ffffff" />

        <Suspense fallback={null}>
          <Model {...props} />
          <Environment resolution={256} frames={1} environmentIntensity={1.7}>
            <Lightformer form="rect" intensity={3} position={[0, 6, 2]} rotation-x={Math.PI / 2} scale={[12, 3, 1]} />
            <Lightformer form="rect" intensity={1.6} position={[-7, 2, 2]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} color="#c9d6ff" />
            <Lightformer form="rect" intensity={1.2} position={[7, 2.5, -1]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} color="#ffd9b0" />
            <Lightformer form="ring" intensity={0.8} position={[0, 1, 8]} scale={4} />
          </Environment>
        </Suspense>

        <ContactShadows position={[0, 0.002, 0]} scale={16} far={5} blur={2.2} opacity={0.75} resolution={1024} color="#000000" />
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
          <Bloom mipmapBlur luminanceThreshold={1} intensity={0.55} radius={0.7} />
          <Vignette offset={0.25} darkness={0.75} />
        </EffectComposer>
      </Canvas>
      <SceneLoader />
    </>
  );
}
