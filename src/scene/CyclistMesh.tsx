import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Outlines } from '@react-three/drei';
import * as THREE from 'three';
import { createCelToonMaterial } from './toonMaterials';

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

const SPOKE_ANGLES = [0, Math.PI / 6, (2 * Math.PI) / 6, (3 * Math.PI) / 6, (4 * Math.PI) / 6, (5 * Math.PI) / 6];

/**
 * Detailed deep-section aero carbon road wheel.
 * Strictly oriented in the vertical YZ plane (axle along X) so `rotation.x += delta` rolls straight forward along +Z!
 */
function RoadWheel({
  isGhost,
  tireMat,
  rimMat,
  accentMat,
  hubMat,
  spokeMat,
}: {
  isGhost: boolean;
  tireMat: THREE.Material;
  rimMat: THREE.Material;
  accentMat: THREE.Material;
  hubMat: THREE.Material;
  spokeMat: THREE.Material;
}) {
  return (
    <group>
      {/* Outer Rubber Tire (vertical YZ plane) */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={tireMat} castShadow={!isGhost}>
        <torusGeometry args={[0.326, 0.022, 12, 32]} />
        {!isGhost && <Outlines thickness={0.012} color="#0b101a" />}
      </mesh>

      {/* Deep-Section 50mm Aero Carbon Rim (vertical YZ plane) */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={rimMat} castShadow={!isGhost}>
        <torusGeometry args={[0.292, 0.024, 10, 32]} />
      </mesh>

      {/* 3 Rim Graphics Decals so wheel rolling motion is unmistakably visible */}
      {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, i) => (
        <mesh
          key={i}
          position={[0, Math.cos(ang) * 0.292, Math.sin(ang) * 0.292]}
          rotation={[ang, 0, 0]}
          material={accentMat}
        >
          <boxGeometry args={[0.049, 0.022, 0.065]} />
        </mesh>
      ))}

      {/* Center Hub & Disc Brake Rotor (cylinder axis rotated to X via [0, 0, PI/2] -> vertical YZ disc!) */}
      <mesh rotation={[0, 0, Math.PI / 2]} material={hubMat}>
        <cylinderGeometry args={[0.036, 0.036, 0.095, 14]} />
      </mesh>
      <mesh position={[-0.038, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={spokeMat}>
        <cylinderGeometry args={[0.088, 0.088, 0.008, 18]} />
      </mesh>

      {/* 12 Radial Spokes (6 full-diameter spokes lying cleanly in vertical YZ plane) */}
      {SPOKE_ANGLES.map((ang, idx) => (
        <mesh key={idx} rotation={[ang, 0, 0]} material={spokeMat}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.56, 5]} />
        </mesh>
      ))}
    </group>
  );
}

export function CyclistMesh({
  isGhost = false,
  ghostColor = '#22d3ee',
  ghostLabel,
  jerseyColor = '#e11d48',
  bikeColor = '#18212f',
  cadenceRpm,
  speedMps,
  isDancing,
  position,
  yaw,
  pitch,
  showGhostTag = false,
  ghostGapText,
}: CyclistMeshProps) {
  const bikeTiltRef = useRef<THREE.Group>(null);
  const riderBodyRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Group>(null);
  const rearWheelRef = useRef<THREE.Group>(null);
  const crankRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const crankPhaseRef = useRef(0);
  const danceBlendRef = useRef(0);

  // Curved carbon road bike frame geometries (TubeGeometry along smooth CatmullRomCurve3)
  const frameGeoms = useMemo(() => {
    const mkTube = (pts: [number, number, number][], r: number, segs = 14) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
        segs,
        r,
        10,
        false
      );

    // Sweeping aero down tube, arched top tube, seat tube, forks, rear stays, and drop bars
    const downTube = mkTube(
      [
        [0, 0.31, -0.05],
        [0, 0.54, 0.16],
        [0, 0.79, 0.36],
      ],
      0.026
    );
    const topTube = mkTube(
      [
        [0, 0.77, -0.19],
        [0, 0.815, 0.08],
        [0, 0.825, 0.36],
      ],
      0.021
    );
    const seatTube = mkTube(
      [
        [0, 0.31, -0.05],
        [0, 0.65, -0.16],
        [0, 0.94, -0.24],
      ],
      0.022
    );
    const headTube = mkTube(
      [
        [0, 0.73, 0.38],
        [0, 0.87, 0.34],
      ],
      0.025,
      8
    );
    const stem = mkTube(
      [
        [0, 0.865, 0.345],
        [0, 0.895, 0.445],
      ],
      0.018,
      6
    );
    // Curved aero fork blades (left & right)
    const forkL = mkTube(
      [
        [-0.032, 0.74, 0.375],
        [-0.048, 0.55, 0.44],
        [-0.052, 0.34, 0.53],
      ],
      0.015
    );
    const forkR = mkTube(
      [
        [0.032, 0.74, 0.375],
        [0.048, 0.55, 0.44],
        [0.052, 0.34, 0.53],
      ],
      0.015
    );
    // Dropped aero seatstays & chainstays (left & right)
    const seatStayL = mkTube(
      [
        [-0.022, 0.71, -0.18],
        [-0.048, 0.54, -0.36],
        [-0.056, 0.34, -0.53],
      ],
      0.011
    );
    const seatStayR = mkTube(
      [
        [0.022, 0.71, -0.18],
        [0.048, 0.54, -0.36],
        [0.056, 0.34, -0.53],
      ],
      0.011
    );
    const chainStayL = mkTube(
      [
        [-0.03, 0.31, -0.05],
        [-0.052, 0.315, -0.29],
        [-0.056, 0.34, -0.53],
      ],
      0.013
    );
    const chainStayR = mkTube(
      [
        [0.03, 0.31, -0.05],
        [0.052, 0.315, -0.29],
        [0.056, 0.34, -0.53],
      ],
      0.013
    );
    // Curved road drop handlebars (tops + smooth drop hooks)
    const dropBar = mkTube(
      [
        [-0.21, 0.77, 0.42],
        [-0.215, 0.81, 0.51],
        [-0.21, 0.895, 0.48],
        [-0.17, 0.898, 0.445],
        [0, 0.898, 0.445],
        [0.17, 0.898, 0.445],
        [0.21, 0.895, 0.48],
        [0.215, 0.81, 0.51],
        [0.21, 0.77, 0.42],
      ],
      0.015,
      28
    );

    // Sculpted aero torso profile via LatheGeometry (organic chest/waist taper)
    const torsoPoints = [
      new THREE.Vector2(0.01, -0.02),
      new THREE.Vector2(0.115, 0.02),
      new THREE.Vector2(0.112, 0.14),
      new THREE.Vector2(0.145, 0.31),
      new THREE.Vector2(0.158, 0.43),
      new THREE.Vector2(0.125, 0.51),
      new THREE.Vector2(0.055, 0.54),
      new THREE.Vector2(0.01, 0.55),
    ];
    const torsoGeom = new THREE.LatheGeometry(torsoPoints, 18);
    torsoGeom.scale(1.06, 1.0, 0.72);

    return {
      downTube,
      topTube,
      seatTube,
      headTube,
      stem,
      forkL,
      forkR,
      seatStayL,
      seatStayR,
      chainStayL,
      chainStayR,
      dropBar,
      torsoGeom,
    };
  }, []);

  // True 3-step cel-shaded materials with warm sunlight rim-light
  const mats = useMemo(() => {
    if (isGhost) {
      const ghostMat = createCelToonMaterial({
        color: ghostColor,
        emissive: ghostColor,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.52,
        rimColor: '#ffffff',
        rimStrength: 0.65,
      });
      const ghostDark = createCelToonMaterial({
        color: ghostColor,
        emissive: ghostColor,
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.42,
        rimColor: '#e0f2fe',
        rimStrength: 0.5,
      });
      return {
        tire: ghostDark,
        rim: ghostMat,
        accent: ghostMat,
        hub: ghostMat,
        spoke: ghostDark,
        frame: ghostMat,
        frameAccent: ghostMat,
        dark: ghostDark,
        jersey: ghostMat,
        stripe: ghostMat,
        skin: ghostMat,
        helmet: ghostMat,
        visor: ghostMat,
        shoe: ghostMat,
        bottle: ghostMat,
      };
    }

    return {
      tire: createCelToonMaterial({ color: '#1b2029', rimColor: '#ffdcb0', rimStrength: 0.25 }),
      rim: createCelToonMaterial({ color: '#273142', rimColor: '#ffe7c4', rimStrength: 0.45 }),
      accent: createCelToonMaterial({ color: '#f8fafc', rimColor: '#ffffff', rimStrength: 0.35 }),
      hub: createCelToonMaterial({ color: '#cbd5e1', rimColor: '#ffffff', rimStrength: 0.5 }),
      spoke: createCelToonMaterial({ color: '#dbe4ef', rimColor: '#ffffff', rimStrength: 0.3 }),
      frame: createCelToonMaterial({ color: bikeColor, rimColor: '#ffdfb0', rimStrength: 0.52 }),
      frameAccent: createCelToonMaterial({ color: '#f43f5e', rimColor: '#ffe4c4', rimStrength: 0.45 }),
      dark: createCelToonMaterial({ color: '#161d29', rimColor: '#ffdcb0', rimStrength: 0.32 }),
      jersey: createCelToonMaterial({ color: jerseyColor, rimColor: '#ffe3b8', rimStrength: 0.52 }),
      stripe: createCelToonMaterial({ color: '#ffffff', rimColor: '#fff5e0', rimStrength: 0.35 }),
      skin: createCelToonMaterial({ color: '#f2c39d', rimColor: '#ffe8cc', rimStrength: 0.36 }),
      helmet: createCelToonMaterial({ color: '#f8fafc', rimColor: '#fff4d8', rimStrength: 0.55 }),
      visor: createCelToonMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.25,
        rimColor: '#bae6fd',
        rimStrength: 0.65,
      }),
      shoe: createCelToonMaterial({ color: '#f8fafc', rimColor: '#ffe4c4', rimStrength: 0.4 }),
      bottle: createCelToonMaterial({ color: '#38bdf8', rimColor: '#ffffff', rimStrength: 0.45 }),
    };
  }, [isGhost, ghostColor, jerseyColor, bikeColor]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const omega = (cadenceRpm / 60) * Math.PI * 2;
    crankPhaseRef.current += omega * dt;
    const phase = crankPhaseRef.current;

    // Wheels roll FORWARD along +Z via +X rotation in the vertical YZ plane!
    const wheelDelta = (speedMps / 0.335) * dt;
    if (frontWheelRef.current) frontWheelRef.current.rotation.x += wheelDelta;
    if (rearWheelRef.current) rearWheelRef.current.rotation.x += wheelDelta;

    // Crank arms rotate forward with cadence around X axis
    if (crankRef.current) crankRef.current.rotation.x = phase;

    // Smooth blend into standing climb (dancing) posture
    const targetDance = isDancing ? 1 : 0;
    danceBlendRef.current += (targetDance - danceBlendRef.current) * Math.min(1, dt * 7);
    const d = danceBlendRef.current;

    // Rhythmic bike sway during standing climb
    if (bikeTiltRef.current) {
      bikeTiltRef.current.rotation.z = Math.sin(phase) * (0.018 + d * 0.135);
    }

    // Rider hips lift out of saddle and shift forward when dancing
    if (riderBodyRef.current) {
      riderBodyRef.current.position.y = 0.99 + d * 0.21 + Math.abs(Math.sin(phase)) * d * 0.045;
      riderBodyRef.current.position.z = -0.17 + d * 0.19;
      riderBodyRef.current.rotation.x = 0.46 + d * 0.15;
      riderBodyRef.current.rotation.z = -Math.sin(phase) * d * 0.085;
    }

    // Subtle head focus bob while climbing
    if (headRef.current) {
      headRef.current.rotation.x = -0.4 + Math.sin(phase * 2) * (0.015 + d * 0.025);
    }

    // Smooth 2-segment leg pedaling synced to crank phase
    if (leftLegRef.current && leftShinRef.current) {
      const lAngle = Math.sin(phase) * 0.56 - 0.34 + d * 0.2;
      leftLegRef.current.rotation.x = lAngle;
      leftShinRef.current.rotation.x = Math.max(0.14, -lAngle * 1.15 + 0.58);
    }
    if (rightLegRef.current && rightShinRef.current) {
      const rAngle = Math.sin(phase + Math.PI) * 0.56 - 0.34 + d * 0.2;
      rightLegRef.current.rotation.x = rAngle;
      rightShinRef.current.rotation.x = Math.max(0.14, -rAngle * 1.15 + 0.58);
    }
  });

  const outlineColor = '#0c1220';

  return (
    <group position={position} rotation={[0, yaw, 0]}>
      {/* Align bike pitch with Namsan road grade */}
      <group rotation={[-pitch, 0, 0]}>
        <group ref={bikeTiltRef}>
          {/* Ground Contact Shadow */}
          {!isGhost && (
            <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.78, 20]} />
              <meshBasicMaterial color="#0b1320" transparent opacity={0.3} />
            </mesh>
          )}

          {/* Rear Wheel (Vertical YZ Plane, spins around X) */}
          <group ref={rearWheelRef} position={[0, 0.34, -0.53]}>
            <RoadWheel
              isGhost={isGhost}
              tireMat={mats.tire}
              rimMat={mats.rim}
              accentMat={mats.accent}
              hubMat={mats.hub}
              spokeMat={mats.spoke}
            />
          </group>

          {/* Front Wheel (Vertical YZ Plane, spins around X) */}
          <group ref={frontWheelRef} position={[0, 0.34, 0.53]}>
            <RoadWheel
              isGhost={isGhost}
              tireMat={mats.tire}
              rimMat={mats.rim}
              accentMat={mats.accent}
              hubMat={mats.hub}
              spokeMat={mats.spoke}
            />
          </group>

          {/* Sculpted Aero Carbon Road Bike Frame */}
          <group>
            <mesh geometry={frameGeoms.downTube} material={mats.frame} castShadow={!isGhost}>
              {!isGhost && <Outlines thickness={0.011} color={outlineColor} />}
            </mesh>
            <mesh geometry={frameGeoms.topTube} material={mats.frame} castShadow={!isGhost}>
              {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
            </mesh>
            <mesh geometry={frameGeoms.seatTube} material={mats.frame} castShadow={!isGhost}>
              {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
            </mesh>
            <mesh geometry={frameGeoms.headTube} material={mats.frameAccent} castShadow={!isGhost} />
            <mesh geometry={frameGeoms.stem} material={mats.dark} />
            <mesh geometry={frameGeoms.forkL} material={mats.frame} castShadow={!isGhost} />
            <mesh geometry={frameGeoms.forkR} material={mats.frame} castShadow={!isGhost} />
            <mesh geometry={frameGeoms.seatStayL} material={mats.frame} />
            <mesh geometry={frameGeoms.seatStayR} material={mats.frame} />
            <mesh geometry={frameGeoms.chainStayL} material={mats.frame} />
            <mesh geometry={frameGeoms.chainStayR} material={mats.frame} />
            <mesh geometry={frameGeoms.dropBar} material={mats.dark} castShadow={!isGhost}>
              {!isGhost && <Outlines thickness={0.009} color={outlineColor} />}
            </mesh>

            {/* Brake Hoods */}
            <mesh position={[-0.21, 0.915, 0.49]} rotation={[0.35, 0, 0]} material={mats.dark}>
              <capsuleGeometry args={[0.018, 0.045, 6, 10]} />
            </mesh>
            <mesh position={[0.21, 0.915, 0.49]} rotation={[0.35, 0, 0]} material={mats.dark}>
              <capsuleGeometry args={[0.018, 0.045, 6, 10]} />
            </mesh>

            {/* Water Bottle on Down Tube */}
            {!isGhost && (
              <group position={[0, 0.56, 0.11]} rotation={[0.74, 0, 0]}>
                <mesh material={mats.bottle}>
                  <capsuleGeometry args={[0.036, 0.11, 6, 12]} />
                </mesh>
                <mesh position={[0, 0.09, 0]} material={mats.dark}>
                  <cylinderGeometry args={[0.024, 0.032, 0.026, 10]} />
                </mesh>
              </group>
            )}

            {/* Aero Road Saddle */}
            <mesh position={[0, 0.97, -0.25]} scale={[0.9, 0.4, 1.8]} material={mats.dark}>
              <sphereGeometry args={[0.075, 12, 10]} />
            </mesh>

            {/* Rotating Crankset, Chainring & Pedals (vertical YZ chainring!) */}
            <group ref={crankRef} position={[0, 0.31, -0.05]}>
              <mesh position={[0.055, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.hub}>
                <cylinderGeometry args={[0.088, 0.088, 0.012, 16]} />
              </mesh>
              {/* Right crank arm + pedal */}
              <mesh position={[0.075, 0.085, 0]} material={mats.dark}>
                <boxGeometry args={[0.016, 0.17, 0.022]} />
              </mesh>
              <mesh position={[0.11, 0.165, 0]} material={mats.hub}>
                <boxGeometry args={[0.06, 0.018, 0.045]} />
              </mesh>
              {/* Left crank arm + pedal */}
              <mesh position={[-0.075, -0.085, 0]} material={mats.dark}>
                <boxGeometry args={[0.016, 0.17, 0.022]} />
              </mesh>
              <mesh position={[-0.11, -0.165, 0]} material={mats.hub}>
                <boxGeometry args={[0.06, 0.018, 0.045]} />
              </mesh>
            </group>

            {/* Bright Red Safety Taillight */}
            {!isGhost && (
              <mesh position={[0, 0.91, -0.31]}>
                <sphereGeometry args={[0.03, 10, 10]} />
                <meshBasicMaterial color="#ff2a4b" />
              </mesh>
            )}
          </group>

          {/* Sculpted Cel-Shaded Cyclist Body */}
          <group ref={riderBodyRef} position={[0, 0.99, -0.17]} rotation={[0.46, 0, 0]}>
            {/* Rounded Pelvis / Bib Shorts */}
            <mesh position={[0, 0.02, 0]} scale={[1.15, 0.85, 0.95]} material={mats.dark} castShadow={!isGhost}>
              <sphereGeometry args={[0.135, 14, 12]} />
              {!isGhost && <Outlines thickness={0.013} color={outlineColor} />}
            </mesh>

            {/* Sculpted Curved Torso / Aero Jersey */}
            <mesh
              position={[0, 0.06, 0.01]}
              geometry={frameGeoms.torsoGeom}
              material={mats.jersey}
              castShadow={!isGhost}
            >
              {!isGhost && <Outlines thickness={0.015} color={outlineColor} />}
            </mesh>

            {/* Crisp White Jersey Chest/Back Racing Band & 3 Rear Pockets */}
            {!isGhost && (
              <>
                <mesh position={[0, 0.36, 0.01]} scale={[1.09, 1, 0.74]} material={mats.stripe}>
                  <cylinderGeometry args={[0.146, 0.134, 0.085, 18]} />
                </mesh>
                {[-0.075, 0, 0.075].map((px, i) => (
                  <mesh key={i} position={[px, 0.16, -0.095]} material={mats.frameAccent}>
                    <boxGeometry args={[0.056, 0.095, 0.03]} />
                  </mesh>
                ))}
              </>
            )}

            {/* Rounded Shoulders */}
            <mesh position={[-0.175, 0.46, 0.02]} material={mats.jersey} castShadow={!isGhost}>
              <sphereGeometry args={[0.072, 12, 10]} />
            </mesh>
            <mesh position={[0.175, 0.46, 0.02]} material={mats.jersey} castShadow={!isGhost}>
              <sphereGeometry args={[0.072, 12, 10]} />
            </mesh>

            {/* Neck, Head & Streamlined Aero Helmet */}
            <group ref={headRef} position={[0, 0.64, 0.06]} rotation={[-0.4, 0, 0]}>
              <mesh position={[0, -0.06, -0.01]} material={mats.skin}>
                <cylinderGeometry args={[0.046, 0.054, 0.09, 10]} />
              </mesh>
              <mesh material={mats.skin} castShadow={!isGhost}>
                <sphereGeometry args={[0.118, 16, 14]} />
                {!isGhost && <Outlines thickness={0.012} color={outlineColor} />}
              </mesh>
              {/* Streamlined Aero Helmet Shell (elongated back tail) */}
              <mesh
                position={[0, 0.048, -0.028]}
                scale={[1.04, 0.88, 1.32]}
                material={mats.helmet}
                castShadow={!isGhost}
              >
                <sphereGeometry args={[0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                {!isGhost && <Outlines thickness={0.014} color={outlineColor} />}
              </mesh>
              {/* Helmet Racing Stripe Accent */}
              {!isGhost && (
                <mesh position={[0, 0.115, -0.03]} scale={[0.25, 0.35, 1.25]} material={mats.frameAccent}>
                  <sphereGeometry args={[0.12, 12, 10]} />
                </mesh>
              )}
              {/* Wrap-Around Cycling Sunglasses */}
              <mesh position={[0, 0.01, 0.1]} scale={[1.15, 0.42, 0.55]} material={mats.visor}>
                <sphereGeometry args={[0.085, 14, 10]} />
              </mesh>
            </group>

            {/* Sculpted Left & Right Arms (Upper Arm Sleeve + Forearm + Gloves on Hoods) */}
            {([-1, 1] as const).map((side) => (
              <group key={side} position={[side * 0.185, 0.44, 0.04]}>
                {/* Upper arm (jersey sleeve) */}
                <mesh
                  position={[side * 0.012, -0.075, 0.125]}
                  rotation={[1.05, 0, -side * 0.08]}
                  material={mats.jersey}
                  castShadow={!isGhost}
                >
                  <capsuleGeometry args={[0.044, 0.19, 8, 12]} />
                  {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
                </mesh>
                {/* Forearm reaching forward */}
                <mesh
                  position={[side * 0.024, -0.155, 0.34]}
                  rotation={[1.28, 0, -side * 0.04]}
                  material={mats.skin}
                  castShadow={!isGhost}
                >
                  <capsuleGeometry args={[0.034, 0.21, 8, 10]} />
                </mesh>
                {/* Cycling glove gripping brake hood */}
                <mesh position={[side * 0.026, -0.19, 0.47]} material={mats.dark}>
                  <sphereGeometry args={[0.038, 10, 10]} />
                </mesh>
              </group>
            ))}

            {/* Left Leg (Rounded Thigh + Knee + Calf + Sock + Aero Cycling Shoe) */}
            <group ref={leftLegRef} position={[-0.105, -0.02, 0.03]}>
              <mesh position={[0, -0.19, 0]} material={mats.dark} castShadow={!isGhost}>
                <capsuleGeometry args={[0.062, 0.26, 8, 12]} />
                {!isGhost && <Outlines thickness={0.011} color={outlineColor} />}
              </mesh>
              <group ref={leftShinRef} position={[0, -0.37, 0]}>
                <mesh position={[0, -0.14, 0]} material={mats.skin} castShadow={!isGhost}>
                  <capsuleGeometry args={[0.044, 0.22, 8, 12]} />
                  {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
                </mesh>
                {/* White aero cycling sock */}
                <mesh position={[0, -0.28, 0]} material={mats.stripe}>
                  <cylinderGeometry args={[0.038, 0.034, 0.11, 10]} />
                </mesh>
                {/* Sculpted road cycling shoe */}
                <mesh position={[0, -0.36, 0.045]} rotation={[Math.PI / 2, 0, 0]} material={mats.shoe}>
                  <capsuleGeometry args={[0.04, 0.11, 8, 10]} />
                  {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
                </mesh>
              </group>
            </group>

            {/* Right Leg */}
            <group ref={rightLegRef} position={[0.105, -0.02, 0.03]}>
              <mesh position={[0, -0.19, 0]} material={mats.dark} castShadow={!isGhost}>
                <capsuleGeometry args={[0.062, 0.26, 8, 12]} />
                {!isGhost && <Outlines thickness={0.011} color={outlineColor} />}
              </mesh>
              <group ref={rightShinRef} position={[0, -0.37, 0]}>
                <mesh position={[0, -0.14, 0]} material={mats.skin} castShadow={!isGhost}>
                  <capsuleGeometry args={[0.044, 0.22, 8, 12]} />
                  {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
                </mesh>
                <mesh position={[0, -0.28, 0]} material={mats.stripe}>
                  <cylinderGeometry args={[0.038, 0.034, 0.11, 10]} />
                </mesh>
                <mesh position={[0, -0.36, 0.045]} rotation={[Math.PI / 2, 0, 0]} material={mats.shoe}>
                  <capsuleGeometry args={[0.04, 0.11, 8, 10]} />
                  {!isGhost && <Outlines thickness={0.01} color={outlineColor} />}
                </mesh>
              </group>
            </group>
          </group>

          {/* Ghost Hologram Halo Ring & Floating Tag */}
          {isGhost && (
            <>
              <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.56, 0.74, 28]} />
                <meshBasicMaterial
                  color={ghostColor}
                  transparent
                  opacity={0.78}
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
