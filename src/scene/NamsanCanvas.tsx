import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import type { CourseData } from '../types/course';
import { sampleCourseAtDistance } from '../engine/physics';
import { useGameStore } from '../store/useGameStore';
import { NamsanRoad } from './NamsanRoad';
import { NamsanScenery } from './NamsanScenery';
import { CyclistMesh } from './CyclistMesh';
import { RoadsideSnapshots } from './RoadsideSnapshots';

interface SceneControllerProps {
  course: CourseData;
}

function SceneController({ course }: SceneControllerProps) {
  const { camera } = useThree();
  const phase = useGameStore((s) => s.phase);
  const distance = useGameStore((s) => s.distance);
  const ghostDistance = useGameStore((s) => s.ghostDistance);
  const speedMps = useGameStore((s) => s.speedMps);
  const cadenceRpm = useGameStore((s) => s.cadenceRpm);
  const isDancing = useGameStore((s) => s.isDancing);
  const selectedGhostId = useGameStore((s) => s.selectedGhostId);
  const ghostOptions = useGameStore((s) => s.ghostOptions);
  const ghostGapSec = useGameStore((s) => s.ghostGapSec);

  const camPosSmooth = useRef(new THREE.Vector3());
  const camLookSmooth = useRef(new THREE.Vector3());
  const initializedCam = useRef(false);

  const activeGhost = useMemo(
    () => ghostOptions.find((g) => g.id === selectedGhostId) ?? ghostOptions[0],
    [ghostOptions, selectedGhostId]
  );

  // Advance physics & update smooth chase / lobby / finish cameras every frame
  useFrame((state, dt) => {
    const store = useGameStore.getState();
    store.tick(dt);

    const s = useGameStore.getState();
    const pose = sampleCourseAtDistance(course.points, s.distance);
    const t = state.clock.elapsedTime;

    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    if (s.phase === 'lobby') {
      // Sweeping sunlit May-June start-line showcase pan
      const orbitAngle = Math.sin(t * 0.25) * 0.55;
      const forward = new THREE.Vector3(pose.tx, 0, pose.tz).normalize();
      const right = new THREE.Vector3(pose.rx, 0, pose.rz).normalize();
      targetPos
        .set(pose.x, pose.y + 3.1, pose.z)
        .addScaledVector(forward, -6.5 * Math.cos(orbitAngle))
        .addScaledVector(right, 6.5 * Math.sin(orbitAngle) + 1.5);
      targetLook
        .set(pose.x, pose.y + 1.6, pose.z)
        .addScaledVector(forward, 14);
    } else if (s.phase === 'finished') {
      // Celebratory slow orbit framing rider, 05 Bus Stop, and Namsan Seoul Tower!
      const angle = t * 0.45;
      targetPos.set(
        pose.x + Math.cos(angle) * 6.5,
        pose.y + 2.8,
        pose.z + Math.sin(angle) * 6.5
      );
      targetLook.set(pose.x, pose.y + 1.5, pose.z);
    } else {
      const fwd = new THREE.Vector3(pose.tx, pose.ty, pose.tz).normalize();
      const right = new THREE.Vector3(pose.rx, 0, pose.rz).normalize();

      // Player rides on the right climbing lane (+1.05m from center)
      const riderX = pose.x + pose.rx * 1.05;
      const riderY = pose.y;
      const riderZ = pose.z + pose.rz * 1.05;

      let backDist = 5.4;
      let upHeight = 2.35;
      let sideOff = 0.25;
      let lookAhead = 16;

      if (s.cameraMode === 'low') {
        backDist = 3.8;
        upHeight = 1.35;
        sideOff = 0.7;
        lookAhead = 22;
      } else if (s.cameraMode === 'side') {
        backDist = 2.2;
        upHeight = 2.1;
        sideOff = 5.4;
        lookAhead = 7;
      } else if (s.cameraMode === 'pov') {
        backDist = -0.35;
        upHeight = 1.52;
        sideOff = 0;
        lookAhead = 28;
      }

      // Apply right-click drag free-orbit offsets around rider
      const totalYaw = pose.yaw + s.cameraOrbitYaw;
      const cosY = Math.cos(totalYaw);
      const sinY = Math.sin(totalYaw);

      if (s.cameraMode === 'pov') {
        targetPos.set(riderX + sinY * 0.42, riderY + upHeight, riderZ + cosY * 0.42);
        targetLook
          .set(riderX, riderY + 1.45, riderZ)
          .addScaledVector(fwd, lookAhead);
      } else {
        const horizBack = backDist * Math.cos(s.cameraOrbitPitch);
        const pitchLift = backDist * Math.sin(s.cameraOrbitPitch) * 0.85;
        targetPos.set(
          riderX - sinY * horizBack + right.x * sideOff,
          riderY + upHeight + pitchLift,
          riderZ - cosY * horizBack + right.z * sideOff
        );
        targetLook
          .set(riderX, riderY + 2.05, riderZ)
          .addScaledVector(fwd, lookAhead);
      }

      // Dynamic attack FOV boost!
      if (camera instanceof THREE.PerspectiveCamera) {
        const targetFov = s.isAttacking && s.bonkRemainingSec <= 0 ? 68 : s.cameraMode === 'pov' ? 66 : 58;
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
      }
    }

    if (!initializedCam.current) {
      camPosSmooth.current.copy(targetPos);
      camLookSmooth.current.copy(targetLook);
      initializedCam.current = true;
    } else {
      const lerpFactor = Math.min(1, dt * (s.cameraMode === 'pov' ? 18 : 7.5));
      camPosSmooth.current.lerp(targetPos, lerpFactor);
      camLookSmooth.current.lerp(targetLook, lerpFactor);
    }

    camera.position.copy(camPosSmooth.current);
    camera.lookAt(camLookSmooth.current);
  });

  const playerPose = sampleCourseAtDistance(course.points, distance);
  const ghostPose = sampleCourseAtDistance(course.points, ghostDistance);
  const ghostDistDiff = Math.abs(ghostDistance - distance);

  const showGhost = phase !== 'lobby' && activeGhost;
  const ghostGapText =
    ghostGapSec <= 0
      ? `-${Math.abs(ghostGapSec).toFixed(1)}s`
      : `+${ghostGapSec.toFixed(1)}s`;

  return (
    <>
      {/* Sunlit May-June Morning Sky & Soft Atmospheric Horizon Haze */}
      <Sky
        distance={450000}
        sunPosition={[180, 145, -90]}
        inclination={0.56}
        azimuth={0.22}
        turbidity={2.6}
        rayleigh={0.85}
      />
      <fogExp2 attach="fog" args={['#cfe8f7', 0.00072]} />

      {/* Warm Sunlight + Golden Back Rim Light + Fresh Spring Forest Bounce Lighting */}
      <hemisphereLight args={['#c2e9ff', '#4b7b44', 1.05]} />
      <directionalLight
        position={[120, 220, -60]}
        intensity={1.75}
        color="#fff5d6"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      {/* Warm golden backlight rim light for anime cel-shading separation */}
      <directionalLight position={[-140, 95, 160]} intensity={0.75} color="#ffcf8c" />

      <NamsanRoad course={course} />
      <NamsanScenery course={course} />
      <RoadsideSnapshots course={course} />

      {/* Player Cyclist (Right Climbing Lane) */}
      <CyclistMesh
        position={[
          playerPose.x + playerPose.rx * 1.05,
          playerPose.y + 0.04,
          playerPose.z + playerPose.rz * 1.05,
        ]}
        yaw={playerPose.yaw}
        pitch={playerPose.pitch}
        cadenceRpm={phase === 'riding' ? cadenceRpm : 0}
        speedMps={phase === 'riding' ? speedMps : 0}
        isDancing={phase === 'riding' && isDancing}
        jerseyColor="#e11d48"
        bikeColor="#111827"
      />

      {/* Hologram PR Ghost Pacer (Slightly left of player climbing lane) */}
      {showGhost && (
        <CyclistMesh
          isGhost
          ghostColor={activeGhost.color}
          ghostLabel={activeGhost.badge}
          ghostGapText={ghostGapText}
          showGhostTag={ghostDistDiff < 140}
          position={[
            ghostPose.x + ghostPose.rx * -0.45,
            ghostPose.y + 0.04,
            ghostPose.z + ghostPose.rz * -0.45,
          ]}
          yaw={ghostPose.yaw}
          pitch={ghostPose.pitch}
          cadenceRpm={phase === 'riding' ? 80 : 0}
          speedMps={phase === 'riding' ? 3.5 : 0}
          isDancing={phase === 'riding' && ghostPose.grade >= 9.0}
        />
      )}
    </>
  );
}

interface NamsanCanvasProps {
  course: CourseData;
}

export function NamsanCanvas({ course }: NamsanCanvasProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 58, near: 0.25, far: 4500 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      className="h-full w-full"
    >
      <SceneController course={course} />
    </Canvas>
  );
}
