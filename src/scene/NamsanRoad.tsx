import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CourseData } from '../types/course';
import { isDistanceInZones, sampleCourseAtDistance } from '../engine/physics';
import { createCelToonMaterial } from './toonMaterials';

interface NamsanRoadProps {
  course: CourseData;
}

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base dark warm asphalt
  ctx.fillStyle = '#3b414b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 48 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Left terracotta/tan pedestrian lane (matches Namsan snapshots 1-6)
  ctx.fillStyle = '#b78262';
  ctx.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 124;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,230,200,0.08)' : 'rgba(60,35,20,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Concrete curb separating sidewalk & road
  ctx.fillStyle = '#cfd4dc';
  ctx.fillRect(126, 0, 12, 512);

  // Double yellow safety stripe along left side of asphalt
  ctx.fillStyle = '#f5c542';
  ctx.fillRect(142, 0, 8, 512);
  ctx.fillRect(156, 0, 8, 512);

  // Subtle dashed center guidance ticks on climb lane
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(322, 40, 6, 150);
  ctx.fillRect(322, 290, 6, 150);

  // Right yellow shoulder line
  ctx.fillStyle = '#f5c542';
  ctx.fillRect(486, 0, 10, 512);

  // Right curb stone edge
  ctx.fillStyle = '#9aa3ad';
  ctx.fillRect(498, 0, 14, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(title: string, subtitle: string, bg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 146, 512, 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(subtitle, 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoneWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c6268';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 32;
    for (let x = -32; x < 288; x += 64) {
      const shade = 104 + ((r * 19 + x * 7) % 34);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade - 2})`;
      ctx.fillRect(x + offset + 2, r * rowH + 2, 60, rowH - 4);
    }
  }

  // Dark square loophole (총안) accent on upper wall
  ctx.fillStyle = '#262b30';
  ctx.fillRect(114, 34, 28, 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function NamsanRoad({ course }: NamsanRoadProps) {
  const fencePostRef = useRef<THREE.InstancedMesh>(null);
  const fenceRailRef = useRef<THREE.InstancedMesh>(null);
  const wallBlockRef = useRef<THREE.InstancedMesh>(null);
  const wallBlockOutlineRef = useRef<THREE.InstancedMesh>(null);
  const wallMerlonRef = useRef<THREE.InstancedMesh>(null);
  const wallMerlonOutlineRef = useRef<THREE.InstancedMesh>(null);
  const rightDeckRef = useRef<THREE.InstancedMesh>(null);

  const roadTexture = useMemo(() => createRoadTexture(), []);
  const stoneWallTexture = useMemo(() => createStoneWallTexture(), []);
  const celMats = useMemo(
    () => ({
      hillGrass: createCelToonMaterial({
        color: '#529446',
        side: THREE.DoubleSide,
        rimColor: '#e9fcc5',
        rimStrength: 0.16,
      }),
      valleyGrass: createCelToonMaterial({
        color: '#43823e',
        side: THREE.DoubleSide,
        rimColor: '#d4f5b8',
        rimStrength: 0.14,
      }),
      woodPost: createCelToonMaterial({ color: '#6e513b', rimColor: '#ffdcb0', rimStrength: 0.25 }),
      woodRail: createCelToonMaterial({ color: '#826147', rimColor: '#ffdcb0', rimStrength: 0.28 }),
      wallBlock: createCelToonMaterial({
        map: stoneWallTexture,
        color: '#e5eaef',
        rimColor: '#ffe1b5',
        rimStrength: 0.34,
      }),
      wallMerlon: createCelToonMaterial({
        map: stoneWallTexture,
        color: '#d2d8e0',
        rimColor: '#ffe1b5',
        rimStrength: 0.38,
      }),
      wallOutline: new THREE.MeshBasicMaterial({ color: '#141c29', side: THREE.BackSide }),
      deckWood: createCelToonMaterial({ color: '#a37855', rimColor: '#ffe3bd', rimStrength: 0.26 }),
    }),
    [stoneWallTexture]
  );
  const startSignTex = useMemo(
    () => createSignTexture('NAMSAN PR START', '남산 약수터 삼거리 · 2.06km', '#0f172a', '#22c55e'),
    []
  );
  const finishSignTex = useMemo(
    () => createSignTexture('NAMSAN PR FINISH', '정상 05번 버스정류장 완주!', '#0f172a', '#f472b6'),
    []
  );

  // Build continuous road ribbon + hillside embankment skirts along the FIT spline
  const { roadGeom, hillSkirtGeom, valleySkirtGeom, samples } = useMemo(() => {
    const totalD = course.meta.totalDistance;
    const step = 4; // dense 4m vertices for super-smooth curves
    const pts = [];
    for (let d = 0; d <= totalD; d += step) {
      pts.push(sampleCourseAtDistance(course.points, d));
    }
    if (totalD - pts[pts.length - 1].d > 0.5) {
      pts.push(sampleCourseAtDistance(course.points, totalD));
    }

    const halfWidth = 4.2;
    const roadPositions: number[] = [];
    const roadNormals: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const hillPos: number[] = [];
    const hillIdx: number[] = [];
    const valleyPos: number[] = [];
    const valleyIdx: number[] = [];

    pts.forEach((p, i) => {
      const lx = p.x - p.rx * halfWidth;
      const lz = p.z - p.rz * halfWidth;
      const rx = p.x + p.rx * halfWidth;
      const rz = p.z + p.rz * halfWidth;

      roadPositions.push(lx, p.y + 0.1, lz, rx, p.y + 0.1, rz);
      roadNormals.push(0, 1, 0, 0, 1, 0);
      const vCoord = p.d / 12;
      roadUvs.push(0, vCoord, 1, vCoord);

      // Right terrain skirt starts strictly outside road edge so grass never overlaps asphalt
      const isRightUp = p.d < 1460;
      const rInnerX = p.x + p.rx * (halfWidth + 0.18);
      const rInnerZ = p.z + p.rz * (halfWidth + 0.18);
      const rOuterX = p.x + p.rx * (halfWidth + (isRightUp ? 28 : 35));
      const rOuterZ = p.z + p.rz * (halfWidth + (isRightUp ? 28 : 35));
      const rOuterY = p.y + (isRightUp ? 13 : -14);
      hillPos.push(rInnerX, p.y - 0.18, rInnerZ, rOuterX, rOuterY, rOuterZ);

      // Left terrain skirt starts strictly outside left road edge
      const isLeftWallRidge = p.d >= 1450;
      const isVista = isDistanceInZones(p.d, course.environmentZones.overlookVistaLeft);
      const lInnerX = p.x - p.rx * (halfWidth + 0.18);
      const lInnerZ = p.z - p.rz * (halfWidth + 0.18);
      const lOuterDist = isLeftWallRidge ? 26 : isVista ? 44 : 30;
      const lOuterY = p.y + (isLeftWallRidge ? 9.5 : isVista ? -26 : -14);
      const lOuterX = p.x - p.rx * (halfWidth + lOuterDist);
      const lOuterZ = p.z - p.rz * (halfWidth + lOuterDist);
      valleyPos.push(lInnerX, p.y - 0.18, lInnerZ, lOuterX, lOuterY, lOuterZ);

      if (i < pts.length - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const dIdx = a + 3;
        // Counter-clockwise winding facing +Y up!
        roadIndices.push(a, b, c, b, dIdx, c);
        hillIdx.push(a, b, c, b, dIdx, c);
        valleyIdx.push(a, c, b, b, c, dIdx);
      }
    });

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    rGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    rGeo.setIndex(roadIndices);
    rGeo.computeVertexNormals();

    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.Float32BufferAttribute(hillPos, 3));
    hGeo.setIndex(hillIdx);
    hGeo.computeVertexNormals();

    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute('position', new THREE.Float32BufferAttribute(valleyPos, 3));
    vGeo.setIndex(valleyIdx);
    vGeo.computeVertexNormals();

    return { roadGeom: rGeo, hillSkirtGeom: hGeo, valleySkirtGeom: vGeo, samples: pts };
  }, [course]);

  // Precompute wooden fence, Hanyangdoseong Stone Fortress Wall, and summit right boardwalk instances
  const { fenceTransforms, wallTransforms, deckTransforms } = useMemo(() => {
    const fPosts: THREE.Matrix4[] = [];
    const fRails: THREE.Matrix4[] = [];
    const wBlocks: THREE.Matrix4[] = [];
    const wMerlons: THREE.Matrix4[] = [];
    const decks: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();
    const totalD = course.meta.totalDistance;

    // Wooden fence along left sidewalk (d=40..1440m)
    for (let d = 40; d <= 1440; d += 4) {
      const p = sampleCourseAtDistance(course.points, d);
      const offset = 4.35;
      dummy.position.set(p.x - p.rx * offset, p.y + 0.55, p.z - p.rz * offset);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fPosts.push(dummy.matrix.clone());

      // Horizontal wooden rail spanning segment
      const pNext = sampleCourseAtDistance(course.points, d + 4);
      const midX = (p.x - p.rx * offset + (pNext.x - pNext.rx * offset)) * 0.5;
      const midY = (p.y + pNext.y) * 0.5 + 0.88;
      const midZ = (p.z - p.rz * offset + (pNext.z - pNext.rz * offset)) * 0.5;
      dummy.position.set(midX, midY, midZ);
      dummy.rotation.set(-p.pitch, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fRails.push(dummy.matrix.clone());
    }

    // Authentic 한양도성 돌담성벽 (Seoul City Wall) along stoneWallLeft zones!
    for (const [startD, endD] of course.environmentZones.stoneWallLeft) {
      // Snapshot 2: behind fence (offset ~7.8m), Snapshot 7: high on ridge (offset ~8.5m, y+2.2), Snapshot 8: right next to road (offset ~6.0m)
      const isMidRidge = startD >= 1400 && startD < 1750;
      const isSummitWall = startD >= 1750;
      const sideOffset = isSummitWall ? 6.0 : isMidRidge ? 9.2 : 8.2;
      const baseLift = isMidRidge ? 2.4 : isSummitWall ? 0.5 : 0.6;

      for (let d = startD; d <= endD; d += 3.2) {
        const p = sampleCourseAtDistance(course.points, d);
        const wx = p.x - p.rx * sideOffset;
        const wz = p.z - p.rz * sideOffset;
        const wy = p.y + baseLift;

        // Main lower stone rampart block
        dummy.position.set(wx, wy + 1.0, wz);
        dummy.rotation.set(-p.pitch * 0.5, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wBlocks.push(dummy.matrix.clone());

        // Crenellated battlement merlon (여장) on top with alternating gaps
        dummy.position.set(wx, wy + 2.35, wz);
        dummy.rotation.set(-p.pitch * 0.5, p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wMerlons.push(dummy.matrix.clone());
      }
    }

    // Summit wooden deck boardwalk on the right (d=1760..2020, matches snapshot 8!)
    for (let d = 1760; d <= Math.min(2020, totalD); d += 3.5) {
      const p = sampleCourseAtDistance(course.points, d);
      dummy.position.set(p.x + p.rx * 5.2, p.y + 0.14, p.z + p.rz * 5.2);
      dummy.rotation.set(-p.pitch, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      decks.push(dummy.matrix.clone());
    }

    return {
      fenceTransforms: { posts: fPosts, rails: fRails },
      wallTransforms: { blocks: wBlocks, merlons: wMerlons },
      deckTransforms: decks,
    };
  }, [course]);

  useEffect(() => {
    if (fencePostRef.current) {
      fenceTransforms.posts.forEach((m, i) => fencePostRef.current!.setMatrixAt(i, m));
      fencePostRef.current.instanceMatrix.needsUpdate = true;
    }
    if (fenceRailRef.current) {
      fenceTransforms.rails.forEach((m, i) => fenceRailRef.current!.setMatrixAt(i, m));
      fenceRailRef.current.instanceMatrix.needsUpdate = true;
    }
    if (wallBlockRef.current) {
      wallTransforms.blocks.forEach((m, i) => wallBlockRef.current!.setMatrixAt(i, m));
      wallBlockRef.current.instanceMatrix.needsUpdate = true;
    }
    if (wallBlockOutlineRef.current) {
      wallTransforms.blocks.forEach((m, i) => wallBlockOutlineRef.current!.setMatrixAt(i, m));
      wallBlockOutlineRef.current.instanceMatrix.needsUpdate = true;
    }
    if (wallMerlonRef.current) {
      wallTransforms.merlons.forEach((m, i) => wallMerlonRef.current!.setMatrixAt(i, m));
      wallMerlonRef.current.instanceMatrix.needsUpdate = true;
    }
    if (wallMerlonOutlineRef.current) {
      wallTransforms.merlons.forEach((m, i) => wallMerlonOutlineRef.current!.setMatrixAt(i, m));
      wallMerlonOutlineRef.current.instanceMatrix.needsUpdate = true;
    }
    if (rightDeckRef.current) {
      deckTransforms.forEach((m, i) => rightDeckRef.current!.setMatrixAt(i, m));
      rightDeckRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [fenceTransforms, wallTransforms, deckTransforms]);

  // Key landmark poses
  const startPose = samples[0];
  const overlookPose = useMemo(() => sampleCourseAtDistance(course.points, 775), [course]);
  const mirrorPose = useMemo(() => sampleCourseAtDistance(course.points, 1565), [course]);
  const finishPose = samples[samples.length - 1];
  const busStopPose = useMemo(
    () => sampleCourseAtDistance(course.points, Math.max(0, course.meta.totalDistance - 14)),
    [course]
  );

  return (
    <group>
      {/* Main Road Ribbon */}
      <mesh geometry={roadGeom} receiveShadow>
        <meshStandardMaterial
          map={roadTexture}
          roughness={0.84}
          metalness={0.04}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Lush May-June Grass & Moss Terrain Skirts (Cel-Shaded) */}
      <mesh geometry={hillSkirtGeom} material={celMats.hillGrass} receiveShadow />
      <mesh geometry={valleySkirtGeom} material={celMats.valleyGrass} receiveShadow />

      {/* Left Wooden Park Fence (Cel-Shaded) */}
      <instancedMesh
        ref={fencePostRef}
        args={[undefined, undefined, fenceTransforms.posts.length]}
        material={celMats.woodPost}
      >
        <boxGeometry args={[0.14, 1.1, 0.14]} />
      </instancedMesh>
      <instancedMesh
        ref={fenceRailRef}
        args={[undefined, undefined, fenceTransforms.rails.length]}
        material={celMats.woodRail}
      >
        <boxGeometry args={[0.1, 0.12, 4.15]} />
      </instancedMesh>

      {/* 한양도성 돌담성벽 (Cel-Shaded Stone Ramparts & Merlons + Crisp Cartoon Outlines!) */}
      <instancedMesh
        ref={wallBlockRef}
        args={[undefined, undefined, wallTransforms.blocks.length]}
        material={celMats.wallBlock}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1.45, 2.2, 3.25]} />
      </instancedMesh>
      <instancedMesh
        ref={wallBlockOutlineRef}
        args={[undefined, undefined, wallTransforms.blocks.length]}
        material={celMats.wallOutline}
      >
        <boxGeometry args={[1.56, 2.31, 3.31]} />
      </instancedMesh>
      <instancedMesh
        ref={wallMerlonRef}
        args={[undefined, undefined, wallTransforms.merlons.length]}
        material={celMats.wallMerlon}
        castShadow
      >
        <boxGeometry args={[1.15, 0.85, 2.3]} />
      </instancedMesh>
      <instancedMesh
        ref={wallMerlonOutlineRef}
        args={[undefined, undefined, wallTransforms.merlons.length]}
        material={celMats.wallOutline}
      >
        <boxGeometry args={[1.26, 0.96, 2.4]} />
      </instancedMesh>

      {/* Summit Right Wooden Deck Boardwalk (Snapshot 8) */}
      <instancedMesh
        ref={rightDeckRef}
        args={[undefined, undefined, deckTransforms.length]}
        material={celMats.deckWood}
      >
        <boxGeometry args={[2.2, 0.2, 3.55]} />
      </instancedMesh>

      {/* Start Gate Arch & Crosswalk (Snapshot 1) */}
      <group position={[startPose.x, startPose.y, startPose.z]} rotation={[0, startPose.yaw, 0]}>
        {/* Crosswalk stripes */}
        {[-2.4, -1.2, 0, 1.2, 2.4].map((offsetX, i) => (
          <mesh key={i} position={[offsetX, 0.08, 3]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.55, 2.8]} />
            <meshBasicMaterial color="#f1f5f9" />
          </mesh>
        ))}
        {/* Arch pillars */}
        <mesh position={[-4.6, 2.7, 0]} castShadow>
          <boxGeometry args={[0.45, 5.4, 0.45]} />
          <meshToonMaterial color="#1e293b" />
        </mesh>
        <mesh position={[4.6, 2.7, 0]} castShadow>
          <boxGeometry args={[0.45, 5.4, 0.45]} />
          <meshToonMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 5.1, 0]}>
          <boxGeometry args={[9.8, 1.45, 0.35]} />
          <meshBasicMaterial map={startSignTex} />
        </mesh>
      </group>

      {/* Mid-Climb Wooden Overlook Deck (Snapshot 4 - Photo Island) */}
      <group
        position={[overlookPose.x - overlookPose.rx * 7.2, overlookPose.y - 0.1, overlookPose.z - overlookPose.rz * 7.2]}
        rotation={[0, overlookPose.yaw, 0]}
      >
        <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.2, 0.3, 18]} />
          <meshToonMaterial color="#8f6848" />
        </mesh>
        {/* Outer viewing railing */}
        <mesh position={[-2.45, 0.9, 0]}>
          <boxGeometry args={[0.14, 0.14, 18]} />
          <meshToonMaterial color="#5c402c" />
        </mesh>
        {[-8, -4, 0, 4, 8].map((zOff, i) => (
          <mesh key={i} position={[-2.45, 0.55, zOff]}>
            <boxGeometry args={[0.16, 1.0, 0.16]} />
            <meshToonMaterial color="#5c402c" />
          </mesh>
        ))}
      </group>

      {/* Orange Convex Corner Mirror at Steep Wall Curve (Snapshot 7) */}
      <group
        position={[mirrorPose.x - mirrorPose.rx * 4.7, mirrorPose.y, mirrorPose.z - mirrorPose.rz * 4.7]}
        rotation={[0, mirrorPose.yaw + 0.4, 0]}
      >
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 2.8, 8]} />
          <meshToonMaterial color="#94a3b8" />
        </mesh>
        <mesh position={[0, 2.75, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.52, 0.52, 0.14, 16]} />
          <meshToonMaterial color="#ea580c" />
        </mesh>
        <mesh position={[0, 2.75, 0.16]}>
          <circleGeometry args={[0.42, 16]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.15} />
        </mesh>
      </group>

      {/* Summit Finish Zone: 05 BUS STOP Shelter, Green Shuttle Bus & Finish Arch (Snapshot 9) */}
      <group position={[busStopPose.x, busStopPose.y, busStopPose.z]} rotation={[0, busStopPose.yaw, 0]}>
        {/* Red-brick bus stop platform on the right */}
        <mesh position={[6.2, 0.12, 0]} receiveShadow>
          <boxGeometry args={[4.2, 0.25, 24]} />
          <meshToonMaterial color="#c86b52" />
        </mesh>

        {/* 05 BUS STOP dark-wood canopy shelter (Right side) */}
        <group position={[6.4, 0.25, 2]}>
          <mesh position={[0, 3.0, 0]} castShadow>
            <boxGeometry args={[3.2, 0.24, 10]} />
            <meshToonMaterial color="#3c2f2a" />
          </mesh>
          <mesh position={[1.3, 1.5, -4.4]}>
            <boxGeometry args={[0.25, 3.0, 0.25]} />
            <meshToonMaterial color="#593f31" />
          </mesh>
          <mesh position={[1.3, 1.5, 4.4]}>
            <boxGeometry args={[0.25, 3.0, 0.25]} />
            <meshToonMaterial color="#593f31" />
          </mesh>
          {/* Bus stop totem pillar */}
          <mesh position={[-1.1, 1.55, -4.2]}>
            <boxGeometry args={[0.5, 3.1, 1.3]} />
            <meshToonMaterial color="#423530" />
          </mesh>
          <mesh position={[-1.37, 1.8, -4.2]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[1.05, 1.4]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
        </group>

        {/* Visitor center modern black building & parked green Namsan 03 shuttle bus (Left side) */}
        <group position={[-9.5, 0.1, 4]}>
          <mesh position={[0, 2.2, 0]} castShadow>
            <boxGeometry args={[6.5, 4.4, 13]} />
            <meshToonMaterial color="#1f242c" />
          </mesh>
          {/* Glass windows */}
          <mesh position={[3.28, 1.8, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[9.5, 2.2]} />
            <meshStandardMaterial color="#38bdf8" metalness={0.6} roughness={0.2} />
          </mesh>
        </group>

        {/* Iconic Green Namsan Shuttle Bus parked on left shoulder */}
        <group position={[-4.9, 0.15, -3]}>
          <mesh position={[0, 1.45, 0]} castShadow>
            <boxGeometry args={[2.3, 2.4, 7.2]} />
            <meshToonMaterial color="#2e9e4f" />
          </mesh>
          <mesh position={[0, 1.85, 0.2]}>
            <boxGeometry args={[2.34, 0.9, 5.6]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.2} />
          </mesh>
        </group>
      </group>

      {/* Overhead Finish Gate Arch */}
      <group position={[finishPose.x, finishPose.y, finishPose.z]} rotation={[0, finishPose.yaw, 0]}>
        <mesh position={[-4.6, 2.8, 0]} castShadow>
          <boxGeometry args={[0.5, 5.6, 0.5]} />
          <meshToonMaterial color="#0f172a" />
        </mesh>
        <mesh position={[4.6, 2.8, 0]} castShadow>
          <boxGeometry args={[0.5, 5.6, 0.5]} />
          <meshToonMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, 5.3, 0]}>
          <boxGeometry args={[9.8, 1.55, 0.4]} />
          <meshBasicMaterial map={finishSignTex} />
        </mesh>
        {/* Checkered finish line */}
        {Array.from({ length: 10 }).map((_, idx) => (
          <mesh key={idx} position={[-3.6 + idx * 0.8, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.8, 1.6]} />
            <meshBasicMaterial color={idx % 2 === 0 ? '#ffffff' : '#0f172a'} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
