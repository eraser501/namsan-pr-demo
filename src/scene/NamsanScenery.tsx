import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CourseData } from '../types/course';
import { isDistanceInZones, sampleCourseAtDistance } from '../engine/physics';
import { useGameStore } from '../store/useGameStore';

interface NamsanSceneryProps {
  course: CourseData;
}

// Deterministic pseudo-random generator so the forest layout is reproducible
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function NamsanScenery({ course }: NamsanSceneryProps) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const greenCrownRef = useRef<THREE.InstancedMesh>(null);
  const lushCrownRef = useRef<THREE.InstancedMesh>(null);
  const sakuraCrownRef = useRef<THREE.InstancedMesh>(null);
  const forsythiaRef = useRef<THREE.InstancedMesh>(null);
  const cityBuildingRef = useRef<THREE.InstancedMesh>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);

  // Build lush May-June green forest + blooming pink cherry blossoms + golden forsythia accents
  const foliage = useMemo(() => {
    const rand = mulberry32(20260515);
    const trunks: THREE.Matrix4[] = [];
    const greenCrowns: THREE.Matrix4[] = [];
    const lushCrowns: THREE.Matrix4[] = [];
    const sakuraCrowns: THREE.Matrix4[] = [];
    const forsythias: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();
    const totalD = course.meta.totalDistance;

    for (let d = 10; d < totalD - 10; d += 5.5) {
      const p = sampleCourseAtDistance(course.points, d);
      const isLeftVista = isDistanceInZones(d, course.environmentZones.overlookVistaLeft);
      const isLeftWall = isDistanceInZones(d, course.environmentZones.stoneWallLeft);
      const isCherryZone = isDistanceInZones(d, course.environmentZones.cherryBlossomClusters);
      const isForsythia = isDistanceInZones(d, course.environmentZones.forsythiaZones);

      // Forsythia bushes along left roadside (matches snapshots 2, 3, 8)
      if (isForsythia && rand() > 0.35) {
        const side = d > 1700 ? 1 : -1;
        const off = 5.1 + rand() * 1.4;
        dummy.position.set(p.x + p.rx * side * off, p.y + 0.35, p.z + p.rz * side * off);
        const s = 0.7 + rand() * 0.65;
        dummy.scale.set(s * 1.3, s * 0.75, s * 1.1);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.updateMatrix();
        forsythias.push(dummy.matrix.clone());
      }

      // Place 2-3 trees on each side, keeping Left Vista open so Seoul skyline shines through!
      const sides: (-1 | 1)[] = [-1, 1];
      for (const side of sides) {
        const count = side === -1 && isLeftVista ? (rand() > 0.7 ? 1 : 0) : 2;

        for (let k = 0; k < count; k++) {
          let baseOffset = 6.8 + k * 7.5 + rand() * 5.2;
          // Push trees slightly behind the stone wall so the fortress wall is clearly visible!
          if (side === -1 && isLeftWall) {
            baseOffset += 4.5;
          }
          // For open left vista, place occasional trees further down the slope so view stays wide open
          let yLift = 0;
          if (side === -1 && isLeftVista) {
            baseOffset = 10.5 + rand() * 9;
            yLift = -7.5 - rand() * 5;
          } else if (side === 1 && d < 1460) {
            // Right hillside climbs up
            yLift = (baseOffset - 5) * 0.42;
          } else if (side === -1 && d >= 1450) {
            // Left hillside climbs up after hairpin
            yLift = (baseOffset - 5) * 0.36;
          } else {
            yLift = -(baseOffset - 5) * 0.38;
          }

          const tx = p.x + p.rx * side * baseOffset;
          const tz = p.z + p.rz * side * baseOffset;
          const ty = p.y + yLift;
          const treeScale = 0.85 + rand() * 0.75;
          const trunkH = 3.2 * treeScale;

          // Trunk
          dummy.position.set(tx, ty + trunkH * 0.5, tz);
          dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
          dummy.scale.set(treeScale * 0.9, treeScale, treeScale * 0.9);
          dummy.updateMatrix();
          trunks.push(dummy.matrix.clone());

          // Crown type: vibrant cherry blossoms sprinkled throughout, denser in cherry zones!
          const cherryChance = isCherryZone ? 0.48 : 0.14;
          const roll = rand();
          const crownY = ty + trunkH + 1.4 * treeScale;
          dummy.position.set(tx, crownY, tz);
          dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
          dummy.scale.set(
            treeScale * (1.2 + rand() * 0.45),
            treeScale * (0.95 + rand() * 0.35),
            treeScale * (1.2 + rand() * 0.45)
          );
          dummy.updateMatrix();

          if (roll < cherryChance) {
            sakuraCrowns.push(dummy.matrix.clone());
          } else if (roll < 0.68) {
            lushCrowns.push(dummy.matrix.clone());
          } else {
            greenCrowns.push(dummy.matrix.clone());
          }
        }
      }
    }

    return { trunks, greenCrowns, lushCrowns, sakuraCrowns, forsythias };
  }, [course]);

  // Stylized Seoul Skyline far below on the South / Southwest valley (visible left-below from mid-late climb!)
  const cityBuildings = useMemo(() => {
    const rand = mulberry32(998877);
    const mats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    // Spread urban blocks across South/Southwest Seoul (Hannam, Itaewon, Gangnam beyond Hangang)
    for (let i = 0; i < 240; i++) {
      const angle = Math.PI * 0.18 + rand() * Math.PI * 0.95; // South-East to West-Southwest
      const dist = 420 + rand() * 1450;
      const cx = -350 + Math.cos(angle) * dist;
      const cz = 350 + Math.sin(angle) * dist;
      const w = 18 + rand() * 34;
      const d = 18 + rand() * 34;
      const h = 22 + Math.pow(rand(), 1.8) * 125;

      dummy.position.set(cx, -125 + h * 0.5, cz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    return mats;
  }, []);

  // Drifting cherry blossom petals around the player
  const petalSeeds = useMemo(() => {
    const rand = mulberry32(551122);
    return Array.from({ length: 140 }).map(() => ({
      ox: (rand() - 0.5) * 44,
      oy: rand() * 14 + 0.5,
      oz: (rand() - 0.5) * 56,
      speedY: 0.65 + rand() * 0.8,
      drift: 0.6 + rand() * 1.4,
      phase: rand() * Math.PI * 2,
      scale: 0.12 + rand() * 0.12,
    }));
  }, []);

  useEffect(() => {
    if (trunkRef.current) {
      foliage.trunks.forEach((m, i) => trunkRef.current!.setMatrixAt(i, m));
      trunkRef.current.instanceMatrix.needsUpdate = true;
    }
    if (greenCrownRef.current) {
      foliage.greenCrowns.forEach((m, i) => greenCrownRef.current!.setMatrixAt(i, m));
      greenCrownRef.current.instanceMatrix.needsUpdate = true;
    }
    if (lushCrownRef.current) {
      foliage.lushCrowns.forEach((m, i) => lushCrownRef.current!.setMatrixAt(i, m));
      lushCrownRef.current.instanceMatrix.needsUpdate = true;
    }
    if (sakuraCrownRef.current) {
      foliage.sakuraCrowns.forEach((m, i) => sakuraCrownRef.current!.setMatrixAt(i, m));
      sakuraCrownRef.current.instanceMatrix.needsUpdate = true;
    }
    if (forsythiaRef.current) {
      foliage.forsythias.forEach((m, i) => forsythiaRef.current!.setMatrixAt(i, m));
      forsythiaRef.current.instanceMatrix.needsUpdate = true;
    }
    if (cityBuildingRef.current) {
      cityBuildings.forEach((m, i) => cityBuildingRef.current!.setMatrixAt(i, m));
      cityBuildingRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [foliage, cityBuildings]);

  const petalDummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    if (!petalsRef.current) return;
    const dist = useGameStore.getState().distance;
    const pose = sampleCourseAtDistance(course.points, dist);
    const t = state.clock.elapsedTime;

    for (let i = 0; i < petalSeeds.length; i++) {
      const s = petalSeeds[i];
      const yCycle = ((s.oy - t * s.speedY) % 14 + 14) % 14;
      const swayX = Math.sin(t * s.drift + s.phase) * 1.8;
      const swayZ = Math.cos(t * s.drift * 0.8 + s.phase) * 1.8;

      petalDummy.position.set(
        pose.x + s.ox + swayX,
        pose.y + yCycle,
        pose.z + s.oz + swayZ
      );
      petalDummy.rotation.set(t * 1.6 + s.phase, t * 1.1, s.phase);
      petalDummy.scale.set(s.scale, s.scale * 0.6, s.scale);
      petalDummy.updateMatrix();
      petalsRef.current.setMatrixAt(i, petalDummy.matrix);
    }
    petalsRef.current.instanceMatrix.needsUpdate = true;
  });

  const { tower } = course;

  return (
    <group>
      {/* Tree Trunks */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, foliage.trunks.length]} castShadow>
        <cylinderGeometry args={[0.22, 0.36, 3.2, 6]} />
        <meshToonMaterial color="#5d4232" />
      </instancedMesh>

      {/* Deep Pine / Emerald May Canopy */}
      <instancedMesh ref={greenCrownRef} args={[undefined, undefined, foliage.greenCrowns.length]} castShadow>
        <dodecahedronGeometry args={[2.1, 0]} />
        <meshToonMaterial color="#2b7a45" />
      </instancedMesh>

      {/* Sunlit Fresh Spring-Green May-June Canopy */}
      <instancedMesh ref={lushCrownRef} args={[undefined, undefined, foliage.lushCrowns.length]} castShadow>
        <dodecahedronGeometry args={[2.25, 0]} />
        <meshToonMaterial color="#57b65b" />
      </instancedMesh>

      {/* Blooming Pink Cherry Blossom Canopy (벚꽃나무) */}
      <instancedMesh ref={sakuraCrownRef} args={[undefined, undefined, foliage.sakuraCrowns.length]} castShadow>
        <dodecahedronGeometry args={[2.35, 1]} />
        <meshToonMaterial color="#ffb8d2" emissive="#f472b6" emissiveIntensity={0.08} />
      </instancedMesh>

      {/* Golden Forsythia Bushes along the wall */}
      <instancedMesh ref={forsythiaRef} args={[undefined, undefined, foliage.forsythias.length]}>
        <dodecahedronGeometry args={[1.05, 0]} />
        <meshToonMaterial color="#facc15" />
      </instancedMesh>

      {/* Drifting Cherry Blossom Petals */}
      <instancedMesh ref={petalsRef} args={[undefined, undefined, petalSeeds.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffd5e5" side={THREE.DoubleSide} transparent opacity={0.85} />
      </instancedMesh>

      {/* Namsan Mountain Core Dome (greens underneath summit & tower) */}
      <mesh position={[tower.x + 120, tower.y - 115, tower.z + 110]} receiveShadow>
        <coneGeometry args={[680, 235, 14]} />
        <meshToonMaterial color="#3c7d42" />
      </mesh>

      {/* Distant Seoul Basin Ground & Shimmering Hangang River (visible Left-Below from Mid-Late Climb!) */}
      <group position={[-400, -126, 750]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[5200, 4200]} />
          <meshToonMaterial color="#9bb5a3" />
        </mesh>
        {/* Shimmering Hangang River curving across southern Seoul */}
        <mesh position={[120, 1.2, 620]} rotation={[-Math.PI / 2, 0, 0.16]}>
          <planeGeometry args={[4800, 260]} />
          <meshStandardMaterial color="#67b8e3" roughness={0.22} metalness={0.35} />
        </mesh>
      </group>

      {/* Stylized Seoul Skyline Silhouette Blocks */}
      <instancedMesh ref={cityBuildingRef} args={[undefined, undefined, cityBuildings.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshToonMaterial color="#c4d3e3" />
      </instancedMesh>

      {/* Iconic Namsan Seoul Tower (N서울타워) at Real Relative Coordinates — scaled cleanly for summit framing! */}
      <group position={[tower.x, tower.y - 6, tower.z]} scale={[0.92, 0.62, 0.92]}>
        {/* Summit Hill Mound & Plaza Base */}
        <mesh position={[0, -10, 0]}>
          <cylinderGeometry args={[32, 85, 22, 12]} />
          <meshToonMaterial color="#428545" />
        </mesh>
        {/* Tower Base Pavilion */}
        <mesh position={[0, 8, 0]}>
          <cylinderGeometry args={[18, 22, 16, 10]} />
          <meshToonMaterial color="#d6dde6" />
        </mesh>
        {/* Main Concrete Tower Shaft */}
        <mesh position={[0, 74, 0]}>
          <cylinderGeometry args={[5.8, 7.6, 126, 16]} />
          <meshToonMaterial color="#f1f5f9" />
        </mesh>
        {/* Lower Observation Collar */}
        <mesh position={[0, 124, 0]}>
          <cylinderGeometry args={[11.5, 9.5, 8, 20]} />
          <meshToonMaterial color="#cbd5e1" />
        </mesh>
        {/* Iconic Upper Observation Pod (Glass + White Cap) */}
        <mesh position={[0, 140, 0]}>
          <cylinderGeometry args={[15.5, 14.5, 18, 24]} />
          <meshStandardMaterial color="#1e3a5f" metalness={0.55} roughness={0.2} />
        </mesh>
        <mesh position={[0, 151, 0]}>
          <cylinderGeometry args={[12.5, 16, 6, 24]} />
          <meshToonMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 129.5, 0]}>
          <cylinderGeometry args={[14.8, 12, 5, 24]} />
          <meshToonMaterial color="#e2e8f0" />
        </mesh>
        {/* Broadcasting Antenna Spire (Red & White Bands) */}
        <mesh position={[0, 174, 0]}>
          <cylinderGeometry args={[2.8, 4.2, 42, 12]} />
          <meshToonMaterial color="#e2e8f0" />
        </mesh>
        <mesh position={[0, 203, 0]}>
          <cylinderGeometry args={[1.4, 2.8, 20, 10]} />
          <meshToonMaterial color="#ef4444" />
        </mesh>
        <mesh position={[0, 224, 0]}>
          <cylinderGeometry args={[0.45, 1.4, 24, 8]} />
          <meshToonMaterial color="#f8fafc" />
        </mesh>
        {/* Glowing Red Aviation Beacon on Tip */}
        <mesh position={[0, 237, 0]}>
          <sphereGeometry args={[2.0, 12, 12]} />
          <meshBasicMaterial color="#ff3b5c" />
        </mesh>
      </group>
    </group>
  );
}
