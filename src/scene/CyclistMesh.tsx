import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

interface CyclistMeshProps {
  isGhost?: boolean;
  ghostColor?: string;
  ghostLabel?: string;
  jerseyColor?: string;
  bikeColor?: string;
  cadenceRpm: number;
  speedMps: number;
  isDancing: boolean;
  position: [number, number, number];
  yaw: number;
  pitch: number;
  showGhostTag?: boolean;
  ghostGapText?: string;
}

export function CyclistMesh({
  isGhost = false,
  ghostColor = '#22d3ee',
  ghostLabel,
  jerseyColor = '#ef4444',
  bikeColor = '#0f172a',
  cadenceRpm,
  speedMps,
  isDancing,
  position,
  yaw,
  pitch,
  showGhostTag = false,
  ghostGapText,
}: CyclistMeshProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bikeTiltRef = useRef<THREE.Group>(null);
  const riderBodyRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Group>(null);
  const rearWheelRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);

  const crankPhaseRef = useRef(0);
  const danceBlendRef = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const omega = (cadenceRpm / 60) * Math.PI * 2;
    crankPhaseRef.current += omega * dt;
    const phase = crankPhaseRef.current;

    // Wheel spin based on linear speed (wheel radius ~0.34m)
    const wheelDelta = (speedMps / 0.34) * dt;
    if (frontWheelRef.current) frontWheelRef.current.rotation.x += wheelDelta;
    if (rearWheelRef.current) rearWheelRef.current.rotation.x += wheelDelta;

    // Smooth blend into standing climb (dancing) posture
    const targetDance = isDancing ? 1 : 0;
    danceBlendRef.current += (targetDance - danceBlendRef.current) * Math.min(1, dt * 7);
    const d = danceBlendRef.current;

    // Bike rhythmic side-to-side sway during standing climb!
    if (bikeTiltRef.current) {
      bikeTiltRef.current.rotation.z = Math.sin(phase) * (0.015 + d * 0.13);
    }

    // Rider hips rise & shift forward over handlebars when dancing
    if (riderBodyRef.current) {
      riderBodyRef.current.position.y = 1.04 + d * 0.22 + Math.abs(Math.sin(phase)) * d * 0.05;
      riderBodyRef.current.position.z = -0.14 + d * 0.2;
      riderBodyRef.current.rotation.x = 0.42 + d * 0.16;
      riderBodyRef.current.rotation.z = -Math.sin(phase) * d * 0.08;
    }

    // 2-segment leg pedaling animation
    if (leftLegRef.current && leftShinRef.current) {
      const lAngle = Math.sin(phase) * 0.55 - 0.35 + d * 0.22;
      leftLegRef.current.rotation.x = lAngle;
      leftShinRef.current.rotation.x = Math.max(0.15, -lAngle * 1.15 + 0.55);
    }
    if (rightLegRef.current && rightShinRef.current) {
      const rAngle = Math.sin(phase + Math.PI) * 0.55 - 0.35 + d * 0.22;
      rightLegRef.current.rotation.x = rAngle;
      rightShinRef.current.rotation.x = Math.max(0.15, -rAngle * 1.15 + 0.55);
    }
  });

  const opacity = isGhost ? 0.48 : 1;
  const transparent = isGhost;

  const mat = (color: string, emissiveIntensity = 0) =>
    isGhost ? (
      <meshToonMaterial
        color={ghostColor}
        emissive={ghostColor}
        emissiveIntensity={0.45}
        transparent
        opacity={opacity}
      />
    ) : (
      <meshToonMaterial color={color} emissive={color} emissiveIntensity={emissiveIntensity} />
    );

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]}>
      {/* Align bike pitch with road climb grade */}
      <group rotation={[-pitch, 0, 0]}>
        <group ref={bikeTiltRef}>
          {/* Ground contact shadow disc */}
          {!isGhost && (
            <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.75, 16]} />
              <meshBasicMaterial color="#0b1320" transparent opacity={0.28} />
            </mesh>
          )}

          {/* Rear Wheel (z = -0.52) */}
          <group ref={rearWheelRef} position={[0, 0.34, -0.52]}>
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow={!isGhost}>
              <torusGeometry args={[0.32, 0.036, 8, 22]} />
              {mat('#1e293b')}
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.29, 0.29, 0.015, 12]} />
              <meshBasicMaterial
                color={isGhost ? ghostColor : '#cbd5e1'}
                transparent
                opacity={isGhost ? 0.22 : 0.22}
                wireframe
              />
            </mesh>
          </group>

          {/* Front Wheel (z = +0.52) */}
          <group ref={frontWheelRef} position={[0, 0.34, 0.52]}>
            <mesh rotation={[0, Math.PI / 2, 0]} castShadow={!isGhost}>
              <torusGeometry args={[0.32, 0.036, 8, 22]} />
              {mat('#1e293b')}
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <cylinderGeometry args={[0.29, 0.29, 0.015, 12]} />
              <meshBasicMaterial
                color={isGhost ? ghostColor : '#cbd5e1'}
                transparent
                opacity={isGhost ? 0.22 : 0.22}
                wireframe
              />
            </mesh>
          </group>

          {/* Carbon Road Bike Frame */}
          <group>
            {/* Down tube */}
            <mesh position={[0, 0.57, 0.14]} rotation={[0.78, 0, 0]} castShadow={!isGhost}>
              <cylinderGeometry args={[0.026, 0.03, 0.72, 8]} />
              {mat(bikeColor)}
            </mesh>
            {/* Top tube */}
            <mesh position={[0, 0.82, 0.07]} rotation={[Math.PI / 2, 0, 0]} castShadow={!isGhost}>
              <cylinderGeometry args={[0.024, 0.024, 0.62, 8]} />
              {mat(bikeColor)}
            </mesh>
            {/* Seat tube */}
            <mesh position={[0, 0.66, -0.17]} rotation={[-0.24, 0, 0]} castShadow={!isGhost}>
              <cylinderGeometry args={[0.024, 0.026, 0.66, 8]} />
              {mat(bikeColor)}
            </mesh>
            {/* Rear stays */}
            <mesh position={[0, 0.36, -0.32]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.44, 6]} />
              {mat(bikeColor)}
            </mesh>
            <mesh position={[0, 0.58, -0.35]} rotation={[-0.65, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.54, 6]} />
              {mat(bikeColor)}
            </mesh>
            {/* Front Fork */}
            <mesh position={[0, 0.58, 0.44]} rotation={[-0.28, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.02, 0.54, 8]} />
              {mat(bikeColor)}
            </mesh>
            {/* Saddle */}
            <mesh position={[0, 0.99, -0.24]}>
              <boxGeometry args={[0.13, 0.05, 0.26]} />
              {mat('#111827')}
            </mesh>
            {/* Drop Handlebars */}
            <mesh position={[0, 0.91, 0.42]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.018, 0.018, 0.44, 8]} />
              {mat('#0f172a')}
            </mesh>
            {/* Rear blinking red safety taillight */}
            {!isGhost && (
              <mesh position={[0, 0.93, -0.32]}>
                <sphereGeometry args={[0.032, 8, 8]} />
                <meshBasicMaterial color="#ff2a4b" />
              </mesh>
            )}
          </group>

          {/* Animated Rider Body */}
          <group ref={riderBodyRef} position={[0, 1.04, -0.14]} rotation={[0.42, 0, 0]}>
            {/* Pelvis / Bib shorts */}
            <mesh position={[0, 0, 0]} castShadow={!isGhost}>
              <boxGeometry args={[0.28, 0.18, 0.22]} />
              {mat('#1e293b')}
            </mesh>

            {/* Torso / Aero Jersey */}
            <mesh position={[0, 0.3, 0.04]} castShadow={!isGhost}>
              <boxGeometry args={[0.31, 0.46, 0.2]} />
              {mat(jerseyColor, isDancing && !isGhost ? 0.16 : 0)}
            </mesh>
            {/* Jersey racing stripe */}
            {!isGhost && (
              <mesh position={[0, 0.34, 0.04]}>
                <boxGeometry args={[0.32, 0.09, 0.21]} />
                <meshToonMaterial color="#ffffff" />
              </mesh>
            )}

            {/* Head & Aero Cycling Helmet */}
            <group position={[0, 0.66, 0.08]} rotation={[-0.36, 0, 0]}>
              <mesh castShadow={!isGhost}>
                <sphereGeometry args={[0.125, 12, 12]} />
                {mat('#f2c6a0')}
              </mesh>
              {/* Helmet shell */}
              <mesh position={[0, 0.05, -0.01]} castShadow={!isGhost}>
                <sphereGeometry args={[0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
                {mat('#f8fafc')}
              </mesh>
              {/* Sunglasses visor */}
              <mesh position={[0, 0.01, 0.11]}>
                <boxGeometry args={[0.18, 0.05, 0.04]} />
                {mat('#0ea5e9', 0.25)}
              </mesh>
            </group>

            {/* Left & Right Arms reaching forward to hoods */}
            <mesh position={[-0.19, 0.24, 0.27]} rotation={[1.05, 0, 0.12]} castShadow={!isGhost}>
              <cylinderGeometry args={[0.042, 0.036, 0.56, 8]} />
              {mat(jerseyColor)}
            </mesh>
            <mesh position={[0.19, 0.24, 0.27]} rotation={[1.05, 0, -0.12]} castShadow={!isGhost}>
              <cylinderGeometry args={[0.042, 0.036, 0.56, 8]} />
              {mat(jerseyColor)}
            </mesh>

            {/* Left Leg (Thigh + Shin + Cycling Shoe) */}
            <group ref={leftLegRef} position={[-0.11, -0.06, 0.04]}>
              <mesh position={[0, -0.19, 0]} castShadow={!isGhost}>
                <cylinderGeometry args={[0.062, 0.048, 0.38, 8]} />
                {mat('#1e293b')}
              </mesh>
              <group ref={leftShinRef} position={[0, -0.38, 0]}>
                <mesh position={[0, -0.18, 0]} castShadow={!isGhost}>
                  <cylinderGeometry args={[0.045, 0.034, 0.36, 8]} />
                  {mat('#f2c6a0')}
                </mesh>
                <mesh position={[0, -0.37, 0.04]}>
                  <boxGeometry args={[0.08, 0.07, 0.18]} />
                  {mat('#f8fafc')}
                </mesh>
              </group>
            </group>

            {/* Right Leg (Thigh + Shin + Cycling Shoe) */}
            <group ref={rightLegRef} position={[0.11, -0.06, 0.04]}>
              <mesh position={[0, -0.19, 0]} castShadow={!isGhost}>
                <cylinderGeometry args={[0.062, 0.048, 0.38, 8]} />
                {mat('#1e293b')}
              </mesh>
              <group ref={rightShinRef} position={[0, -0.38, 0]}>
                <mesh position={[0, -0.18, 0]} castShadow={!isGhost}>
                  <cylinderGeometry args={[0.045, 0.034, 0.36, 8]} />
                  {mat('#f2c6a0')}
                </mesh>
                <mesh position={[0, -0.37, 0.04]}>
                  <boxGeometry args={[0.08, 0.07, 0.18]} />
                  {mat('#f8fafc')}
                </mesh>
              </group>
            </group>
          </group>

          {/* Ghost Hologram Halo Ring & Floating Tag */}
          {isGhost && (
            <>
              <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.55, 0.72, 24]} />
                <meshBasicMaterial
                  color={ghostColor}
                  transparent={transparent}
                  opacity={0.75}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {showGhostTag && ghostLabel && (
                <Html position={[0, 2.25, 0]} center distanceFactor={14}>
                  <div
                    className="pointer-events-none whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-white shadow-lg"
                    style={{
                      background: 'rgba(10, 18, 30, 0.84)',
                      border: `1.5px solid ${ghostColor}`,
                    }}
                  >
                    <span>{ghostLabel}</span>
                    {ghostGapText && <span className="ml-1.5 font-telemetry opacity-90">{ghostGapText}</span>}
                  </div>
                </Html>
              )}
            </>
          )}
        </group>
      </group>
    </group>
  );
}
