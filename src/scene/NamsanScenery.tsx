import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CourseData } from '../types/course';
import { isDistanceInZones, sampleCourseAtDistance } from '../engine/physics';
import { useGameStore } from '../store/useGameStore';
import { GlbForest, type TreePlacement } from './GlbForest';
import { createCelToonMaterial } from './toonMaterials';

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
  const forsythiaRef = useRef<THREE.InstancedMesh>(null);
  const cityBuildingRef = useRef<THREE.InstancedMesh>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);

  // Build lush May-June GLB tree placements (Quaternius + Twisted + Konta Sakura) + golden forsythia
  const { treePlacements, forsythias } = useMemo(() => {
    const rand = mulberry32(20260515);
    const placements: TreePlacement[] = [];
    const forsythiaMats: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();
    const totalD = course.meta.totalDistance;

    for (let d = 14; d < totalD - 16; d += 14) {
      const p = sampleCourseAtDistance(course.points, d);
      const isLeftVista = isDistanceInZones(d, course.environmentZones.overlookVistaLeft);
      const isLeftWall = isDistanceInZones(d, course.environmentZones.stoneWallLeft);
      const isCherryZone = isDistanceInZones(d, course.environmentZones.cherryBlossomClusters);
      const isForsythia = isDistanceInZones(d, course.environmentZones.forsythiaZones);

      // Forsythia bushes along roadside (matches snapshots 2, 3, 8)
      if (isForsythia && rand() > 0.2) {
        const side = d > 1700 ? 1 : -1;
        const off = 5.2 + rand() * 1.3;
        dummy.position.set(p.x + p.rx * side * off, p.y + 0.35, p.z + p.rz * side * off);
        const s = 0.8 + rand() * 0.55;
        dummy.scale.set(s * 1.25, s * 0.72, s * 1.1);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.updateMatrix();
        forsythiaMats.push(dummy.matrix.clone());
      }

      // Place detailed GLB trees on both sides while keeping Left Vista open for Seoul skyline!
      const sides: (-1 | 1)[] = [-1, 1];
      for (const side of sides) {
        const count = side === -1 && isLeftVista ? (rand() > 0.8 ? 1 : 0) : 1;

        for (let k = 0; k < count; k++) {
          let baseOffset = 7.6 + rand() * 4.5;
          // Push trees behind the stone wall so the fortress wall is clearly visible
          if (side === -1 && isLeftWall) {
            baseOffset += 4.2;
          }

          let yLift = 0;
          if (side === -1 && isLeftVista) {
            baseOffset = 12.0 + rand() * 8;
            yLift = -8.0 - rand() * 4.5;
          } else if (side === 1 && d < 1460) {
            yLift = (baseOffset - 5) * 0.38;
          } else if (side === -1 && d >= 1450) {
            yLift = (baseOffset - 5) * 0.32;
          } else {
            yLift = -(baseOffset - 5) * 0.34;
          }

          const tx = p.x + p.rx * side * baseOffset;
          const tz = p.z + p.rz * side * baseOffset;
          const ty = p.y + yLift - 0.35;

          const cherryChance = isCherryZone ? 0.45 : 0.16;
          const roll = rand();
          let kind: TreePlacement['kind'] = 'normal5';
          if (roll < cherryChance) {
            kind = 'sakura';
          } else if (roll < 0.62) {
            kind = 'normal5';
          } else if (roll < 0.84) {
            kind = 'normal1';
          } else {
            kind = 'twisted';
          }

          // Generous Namsan tree heights (9.5m ~ 14m) for lush May-June canopy
          const heightMeters =
            kind === 'sakura'
              ? 8.8 + rand() * 3.6
              : kind === 'twisted'
                ? 9.8 + rand() * 3.8
                : 9.5 + rand() * 4.5;
          const widthJitter = 0.95 + rand() * 0.25;

          dummy.position.set(tx, ty, tz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(heightMeters * widthJitter, heightMeters, heightMeters * widthJitter);
          dummy.updateMatrix();
          placements.push({ d, matrix: dummy.matrix.clone(), kind });
        }
      }
    }

    return { treePlacements: placements, forsythias: forsythiaMats };
  }, [course]);

  // Stylized Seoul Skyline far below on the South / Southwest valley
  const cityBuildings = useMemo(() => {
    const rand = mulberry32(998877);
    const mats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 240; i++) {
      const angle = Math.PI * 0.18 + rand() * Math.PI * 0.95;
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
    return Array.from({ length: 150 }).map(() => ({
      ox: (rand() - 0.5) * 44,
      oy: rand() * 14 + 0.5,
      oz: (rand() - 0.5) * 56,
      speedY: 0.65 + rand() * 0.8,
      drift: 0.6 + rand() * 1.4,
      phase: rand() * Math.PI * 2,
      scale: 0.13 + rand() * 0.12,
    }));
  }, []);

  // Cel-shaded materials with warm rim light for scenery & Namsan Tower
  const celMats = useMemo(
    () => ({
      forsythia: createCelToonMaterial({ color: '#facc15', rimColor: '#fff5b0', rimStrength: 0.35 }),
      mountain: createCelToonMaterial({ color: '#3f8444', rimColor: '#d9f99d', rimStrength: 0.2 }),
      basin: createCelToonMaterial({ color: '#9bb8a4', rimStrength: 0.1 }),
      city: createCelToonMaterial({ color: '#c4d5e8', rimColor: '#fff0d4', rimStrength: 0.25 }),
      towerWhite: createCelToonMaterial({ color: '#f8fafc', rimColor: '#ffdfb0', rimStrength: 0.45 }),
      towerGray: createCelToonMaterial({ color: '#cbd5e1', rimColor: '#ffdfb0', rimStrength: 0.35 }),
      towerRed: createCelToonMaterial({ color: '#ef4444', rimColor: '#ffd4c4', rimStrength: 0.4 }),
      towerGlass: createCelToonMaterial({
        color: '#1e3a5f',
        rimColor: '#93c5fd',
        rimStrength: 0.6,
      }),
    }),
    []
  );

  useEffect(() => {
    if (forsythiaRef.current) {
      forsythias.forEach((m, i) => forsythiaRef.current!.setMatrixAt(i, m));
      forsythiaRef.current.instanceMatrix.needsUpdate = true;
    }
    if (cityBuildingRef.current) {
      cityBuildings.forEach((m, i) => cityBuildingRef.current!.setMatrixAt(i, m));
      cityBuildingRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [forsythias, cityBuildings]);

  const petalDummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    if (!petalsRef.current) return;
    const dist = useGameStore.getState().distance;
    const pose = sampleCourseAtDistance(course.points, dist);
    const t = state.clock.elapsedTime;

    for (let i = 0; i < petalSeeds.length; i++) {
      const s = petalSeeds[i];
      const yCycle = (((s.oy - t * s.speedY) % 14) + 14) % 14;
      const swayX = Math.sin(t * s.drift + s.phase) * 1.8;
      const swayZ = Math.cos(t * s.drift * 0.8 + s.phase) * 1.8;

      petalDummy.position.set(pose.x + s.ox + swayX, pose.y + yCycle, pose.z + s.oz + swayZ);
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
      {/* 3 Uploaded GLB Tree Models (Quaternius + Twisted + Konta Cherry Blossom) */}
      <Suspense fallback={null}>
        <GlbForest placements={treePlacements} />
      </Suspense>

      {/* Golden Forsythia Bushes along the wall */}
      <instancedMesh ref={forsythiaRef} args={[undefined, undefined, forsythias.length]} material={celMats.forsythia}>
        <icosahedronGeometry args={[0.95, 1]} />
      </instancedMesh>

      {/* Drifting Cherry Blossom Petals */}
      <instancedMesh ref={petalsRef} args={[undefined, undefined, petalSeeds.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffd5e5" side={THREE.DoubleSide} transparent opacity={0.88} />
      </instancedMesh>

      {/* Namsan Mountain Core Dome */}
      <mesh position={[tower.x + 120, tower.y - 115, tower.z + 110]} material={celMats.mountain} receiveShadow>
        <coneGeometry args={[680, 235, 16]} />
      </mesh>

      {/* Distant Seoul Basin Ground & Shimmering Hangang River */}
      <group position={[-400, -126, 750]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={celMats.basin}>
          <planeGeometry args={[5200, 4200]} />
        </mesh>
        <mesh position={[120, 1.2, 620]} rotation={[-Math.PI / 2, 0, 0.16]}>
          <meshStandardMaterial color="#67b8e3" roughness={0.22} metalness={0.35} />
          <planeGeometry args={[4800, 260]} />
        </mesh>
      </group>

      {/* Stylized Seoul Skyline Silhouette Blocks */}
      <instancedMesh
        ref={cityBuildingRef}
        args={[undefined, undefined, cityBuildings.length]}
        material={celMats.city}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      {/* Iconic Namsan Seoul Tower (N서울타워) with Cel-Shading & Rim Light */}
      <group position={[tower.x, tower.y - 6, tower.z]} scale={[0.92, 0.62, 0.92]}>
        <mesh position={[0, -10, 0]} material={celMats.mountain}>
          <cylinderGeometry args={[32, 85, 22, 14]} />
        </mesh>
        <mesh position={[0, 8, 0]} material={celMats.towerGray}>
          <cylinderGeometry args={[18, 22, 16, 12]} />
        </mesh>
        <mesh position={[0, 74, 0]} material={celMats.towerWhite}>
          <cylinderGeometry args={[5.8, 7.6, 126, 20]} />
        </mesh>
        <mesh position={[0, 124, 0]} material={celMats.towerGray}>
          <cylinderGeometry args={[11.5, 9.5, 8, 20]} />
        </mesh>
        <mesh position={[0, 140, 0]} material={celMats.towerGlass}>
          <cylinderGeometry args={[15.5, 14.5, 18, 24]} />
        </mesh>
        <mesh position={[0, 151, 0]} material={celMats.towerWhite}>
          <cylinderGeometry args={[12.5, 16, 6, 24]} />
        </mesh>
        <mesh position={[0, 129.5, 0]} material={celMats.towerGray}>
          <cylinderGeometry args={[14.8, 12, 5, 24]} />
        </mesh>
        <mesh position={[0, 174, 0]} material={celMats.towerWhite}>
          <cylinderGeometry args={[2.8, 4.2, 42, 12]} />
        </mesh>
        <mesh position={[0, 203, 0]} material={celMats.towerRed}>
          <cylinderGeometry args={[1.4, 2.8, 20, 10]} />
        </mesh>
        <mesh position={[0, 224, 0]} material={celMats.towerWhite}>
          <cylinderGeometry args={[0.45, 1.4, 24, 8]} />
        </mesh>
        <mesh position={[0, 237, 0]}>
          <sphereGeometry args={[2.0, 12, 12]} />
          <meshBasicMaterial color="#ff3b5c" />
        </mesh>
      </group>
    </group>
  );
}
