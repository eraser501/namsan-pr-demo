import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import type { CourseData, CourseLandmark } from '../types/course';
import { sampleCourseAtDistance } from '../engine/physics';
import { useGameStore } from '../store/useGameStore';
import { getLandmarkImageUrl } from '../assets/landmarkImages';

interface RoadsideSnapshotsProps {
  course: CourseData;
}

interface LandmarkSignProps {
  landmark: CourseLandmark;
  position: [number, number, number];
  yaw: number;
  isNear: boolean;
}

function LandmarkBillboard({ landmark, position, yaw, isNear }: LandmarkSignProps) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load(getLandmarkImageUrl(landmark.order), (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      setTexture(tex);
    });
    return () => {
      active = false;
    };
  }, [landmark.imageUrl]);

  return (
    <group position={position} rotation={[0, yaw, 0]}>
      {/* Wooden Park Signpost Legs */}
      <mesh position={[-1.4, 1.35, 0]} castShadow>
        <boxGeometry args={[0.16, 2.7, 0.16]} />
        <meshToonMaterial color="#4b382c" />
      </mesh>
      <mesh position={[1.4, 1.35, 0]} castShadow>
        <boxGeometry args={[0.16, 2.7, 0.16]} />
        <meshToonMaterial color="#4b382c" />
      </mesh>

      {/* Stylized Frame Backing */}
      <mesh position={[0, 2.85, 0]} castShadow>
        <boxGeometry args={[4.4, 2.55, 0.18]} />
        <meshToonMaterial
          color={isNear ? '#f472b6' : '#1e293b'}
          emissive={isNear ? '#ec4899' : '#000000'}
          emissiveIntensity={isNear ? 0.35 : 0}
        />
      </mesh>

      {/* Actual Namsan Snapshot Texture */}
      {texture && (
        <mesh position={[0, 2.85, 0.11]}>
          <planeGeometry args={[4.15, 2.3]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      )}

      {/* Floating Landmark Tag when approaching within 95m */}
      {isNear && (
        <Html position={[0, 4.55, 0]} center distanceFactor={22}>
          <div className="pointer-events-none whitespace-nowrap rounded-lg border border-white/25 bg-slate-950/85 px-2.5 py-1 text-xs font-bold text-white shadow-xl backdrop-blur-md">
            <span className="mr-1.5 rounded bg-pink-500/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              #{landmark.order} {landmark.tag}
            </span>
            {landmark.title}
          </div>
        </Html>
      )}
    </group>
  );
}

export function RoadsideSnapshots({ course }: RoadsideSnapshotsProps) {
  const showRoadsideSnapshots = useGameStore((s) => s.showRoadsideSnapshots);
  const playerDistance = useGameStore((s) => s.distance);

  const placedLandmarks = useMemo(() => {
    return course.landmarks.map((lm) => {
      const pose = sampleCourseAtDistance(course.points, lm.d);
      const sideSign = lm.side === 'right' ? 1 : -1;
      const offset = 7.4;
      const x = pose.x + pose.rx * sideSign * offset;
      const z = pose.z + pose.rz * sideSign * offset;
      // Face slightly back toward approaching cyclist so the snapshot is super easy to see while climbing!
      const yaw = pose.yaw + Math.PI + sideSign * 0.28;
      return {
        landmark: lm,
        position: [x, pose.y + 0.1, z] as [number, number, number],
        yaw,
      };
    });
  }, [course]);

  if (!showRoadsideSnapshots) return null;

  return (
    <group>
      {placedLandmarks.map(({ landmark, position, yaw }) => {
        const distDiff = landmark.d - playerDistance;
        const isNear = distDiff > -18 && distDiff < 95;
        return (
          <LandmarkBillboard
            key={landmark.id}
            landmark={landmark}
            position={position}
            yaw={yaw}
            isNear={isNear}
          />
        );
      })}
    </group>
  );
}
