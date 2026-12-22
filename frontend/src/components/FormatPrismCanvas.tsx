import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useTheme } from "../context/theme-context";

interface SlabStackProps {
  pointerTarget: React.MutableRefObject<{ x: number; y: number }>;
  isDark: boolean;
}

function createRoundedSlabGeometry(width: number, depth: number, height: number, radius: number) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw, hd);

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function SlabStack({ pointerTarget, isDark }: SlabStackProps) {
  const groupRef = useRef<THREE.Group>(null);
  const topSlabRef = useRef<THREE.Mesh>(null);
  const midSlabRef = useRef<THREE.Mesh>(null);
  const botSlabRef = useRef<THREE.Mesh>(null);
  const introProgress = useRef(0);
  const { invalidate } = useThree();

  const geometries = useMemo(() => {
    return {
      bottom: createRoundedSlabGeometry(2.35, 1.75, 0.09, 0.16),
      middle: createRoundedSlabGeometry(2.05, 1.52, 0.085, 0.15),
      top: createRoundedSlabGeometry(1.72, 1.28, 0.1, 0.14),
      ring: new THREE.RingGeometry(0.32, 0.37, 40),
    };
  }, []);

  const materials = useMemo(() => {
    return {
      bottom: new THREE.MeshStandardMaterial({
        color: isDark ? "#2c2a25" : "#dedad0",
        roughness: 0.62,
        metalness: 0.12,
      }),
      middle: new THREE.MeshPhysicalMaterial({
        color: isDark ? "#f2efe9" : "#ffffff",
        roughness: 0.28,
        metalness: 0.05,
        transmission: isDark ? 0.12 : 0.22,
        transparent: true,
        opacity: isDark ? 0.88 : 0.94,
      }),
      top: new THREE.MeshStandardMaterial({
        color: isDark ? "#df4635" : "#c83222",
        roughness: 0.32,
        metalness: 0.22,
      }),
      ring: new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
    };
  }, [isDark]);

  useEffect(() => {
    return () => {
      geometries.bottom.dispose();
      geometries.middle.dispose();
      geometries.top.dispose();
      geometries.ring.dispose();
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      materials.bottom.dispose();
      materials.middle.dispose();
      materials.top.dispose();
      materials.ring.dispose();
    };
  }, [materials]);

  // Trigger initial intro settle
  useEffect(() => {
    invalidate();
  }, [invalidate, isDark]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const group = groupRef.current;
    if (!group) return;

    let needsMore = false;
    if (introProgress.current < 1) {
      introProgress.current = Math.min(1, introProgress.current + delta * 1.45);
      needsMore = true;
    }

    const eased = 1 - Math.pow(1 - introProgress.current, 3);
    const targetRotY = -0.58 + pointerTarget.current.x * 0.26;
    const targetRotX = 0.42 + pointerTarget.current.y * 0.16;

    group.rotation.y += (targetRotY - group.rotation.y) * Math.min(1, delta * 7.5);
    group.rotation.x += (targetRotX - group.rotation.x) * Math.min(1, delta * 7.5);

    if (
      Math.abs(targetRotY - group.rotation.y) > 0.0015 ||
      Math.abs(targetRotX - group.rotation.x) > 0.0015
    ) {
      needsMore = true;
    }

    const spread = 0.42 + eased * 0.16;
    if (botSlabRef.current) botSlabRef.current.position.y = -spread;
    if (midSlabRef.current) midSlabRef.current.position.y = 0;
    if (topSlabRef.current) topSlabRef.current.position.y = spread;

    if (needsMore) invalidate();
  });

  return (
    <group ref={groupRef} rotation={[0.42, -0.58, 0.02]}>
      <mesh
        ref={botSlabRef}
        geometry={geometries.bottom}
        material={materials.bottom}
        position={[0, -0.58, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        ref={midSlabRef}
        geometry={geometries.middle}
        material={materials.middle}
        position={[0, 0, 0]}
        castShadow
        receiveShadow
      />
      <group position={[0, 0.58, 0]}>
        <mesh
          ref={topSlabRef}
          geometry={geometries.top}
          material={materials.top}
          position={[0, 0, 0]}
          castShadow
        />
        <mesh
          geometry={geometries.ring}
          material={materials.ring}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.082, 0]}
        />
      </group>
    </group>
  );
}

function DemandInvalidator({
  containerRef,
  pointerTarget,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  pointerTarget: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const { invalidate } = useThree();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      pointerTarget.current.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.current.y = Math.max(-1, Math.min(1, ny));
      invalidate();
    };

    const handleLeave = () => {
      pointerTarget.current.x = 0;
      pointerTarget.current.y = 0;
      invalidate();
    };

    el.addEventListener("pointermove", handleMove, { passive: true });
    el.addEventListener("pointerleave", handleLeave, { passive: true });
    return () => {
      el.removeEventListener("pointermove", handleMove);
      el.removeEventListener("pointerleave", handleLeave);
    };
  }, [containerRef, pointerTarget, invalidate]);

  return null;
}

export default function FormatPrismCanvas({ onContextLost }: { onContextLost: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerTarget = useRef({ x: 0, y: 0 });
  const { theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div ref={containerRef} className="h-[220px] w-[320px] select-none" aria-hidden="true">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.35, 5.55], fov: 32 }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            "webglcontextlost",
            (event) => {
              event.preventDefault();
              onContextLost();
            },
            { once: true }
          );
        }}
      >
        <ambientLight intensity={isDark ? 0.65 : 0.85} />
        <directionalLight position={[4, 6, 5]} intensity={isDark ? 1.4 : 1.35} color="#fff7ee" />
        <directionalLight position={[-4, 2, -3]} intensity={0.45} color={isDark ? "#ff9f8f" : "#dce6f7"} />
        <DemandInvalidator containerRef={containerRef} pointerTarget={pointerTarget} />
        <SlabStack pointerTarget={pointerTarget} isDark={isDark} />
      </Canvas>
    </div>
  );
}
