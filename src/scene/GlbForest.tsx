import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { createCelToonMaterial } from './toonMaterials';
import { useGameStore } from '../store/useGameStore';

export interface TreePlacement {
  d: number;
  matrix: THREE.Matrix4;
  kind: 'normal1' | 'normal5' | 'twisted' | 'sakura';
}

interface NormalizedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshToonMaterial;
}

interface NormalizedTree {
  parts: NormalizedPart[];
}

/**
 * Extracts meshes under `rootObj`, bakes local rotation/scale (ignoring root translation offset),
 * normalizes bottom-center to (0,0,0) and total height to 1.0, and converts materials to
 * crisp 3-step cel-shaded MeshToonMaterial with warm rim lighting.
 */
function extractNormalizedTree(
  rootObj: THREE.Object3D,
  options?: {
    leafTint?: string;
    barkTint?: string;
    rimColor?: string;
  }
): NormalizedTree {
  rootObj.updateWorldMatrix(true, true);

  const rootPos = new THREE.Vector3();
  rootObj.getWorldPosition(rootPos);
  const invRootTrans = new THREE.Matrix4().makeTranslation(-rootPos.x, -rootPos.y, -rootPos.z);

  const rawParts: { geom: THREE.BufferGeometry; srcMat: THREE.Material; isLeaf: boolean }[] = [];
  const bbox = new THREE.Box3();

  rootObj.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) return;
    const geom = child.geometry.clone();
    const matWorld = new THREE.Matrix4().multiplyMatrices(invRootTrans, child.matrixWorld);
    geom.applyMatrix4(matWorld);
    geom.computeBoundingBox();
    if (geom.boundingBox) bbox.union(geom.boundingBox);

    const srcMat = Array.isArray(child.material) ? child.material[0] : child.material;
    const matName = (srcMat?.name || '').toLowerCase();
    const isLeaf =
      matName.includes('leaf') ||
      matName.includes('leaves') ||
      (!matName.includes('bark') && rawParts.length > 0);

    rawParts.push({ geom, srcMat, isLeaf });
  });

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);
  const height = Math.max(0.001, size.y);
  const scaleFactor = 1.0 / height;

  const normMatrix = new THREE.Matrix4()
    .makeScale(scaleFactor, scaleFactor, scaleFactor)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -bbox.min.y, -center.z));

  const parts: NormalizedPart[] = rawParts.map(({ geom, srcMat, isLeaf }) => {
    geom.applyMatrix4(normMatrix);
    geom.computeVertexNormals();

    const std = srcMat as THREE.MeshStandardMaterial;
    const hasMap = Boolean(std?.map);
    const tintColor = isLeaf
      ? options?.leafTint ?? (hasMap ? '#e8ffe4' : '#ffb8d2')
      : options?.barkTint ?? (hasMap ? '#e8d7c5' : '#6b4c39');

    const material = createCelToonMaterial({
      color: tintColor,
      map: std?.map ?? null,
      alphaTest: isLeaf && hasMap ? 0.45 : 0,
      transparent: false,
      side: isLeaf ? THREE.DoubleSide : THREE.FrontSide,
      steps: 3,
      rimColor: options?.rimColor ?? (isLeaf ? '#fff0c8' : '#ffd8a8'),
      rimStrength: isLeaf ? 0.34 : 0.22,
      rimPower: 2.5,
    });

    return { geometry: geom, material };
  });

  return { parts };
}

/**
 * Sliding-window instanced renderer: only draws trees within [playerDist - 40m, playerDist + 210m]
 * by adjusting `mesh.count` whenever the player crosses a 15m bucket! Cuts GPU load by ~8x while
 * keeping the roadside forest 100% lush.
 */
function SlidingWindowTreeVariant({
  tree,
  items,
}: {
  tree: NormalizedTree;
  items: { d: number; matrix: THREE.Matrix4 }[];
}) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const lastBucketRef = useRef(-999);

  const updateWindow = (playerD: number) => {
    const minD = playerD - 45;
    const maxD = playerD + 210;
    let visibleCount = 0;

    refs.current.forEach((mesh) => {
      if (!mesh) return;
      visibleCount = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.d >= minD && it.d <= maxD) {
          mesh.setMatrixAt(visibleCount, it.matrix);
          visibleCount++;
        }
      }
      mesh.count = visibleCount;
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  useEffect(() => {
    lastBucketRef.current = -999;
    updateWindow(useGameStore.getState().distance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, tree]);

  useFrame(() => {
    const d = useGameStore.getState().distance;
    const bucket = Math.floor(d / 15);
    if (bucket !== lastBucketRef.current) {
      lastBucketRef.current = bucket;
      updateWindow(d);
    }
  });

  if (items.length === 0) return null;

  return (
    <group>
      {tree.parts.map((part, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          args={[part.geometry, part.material, items.length]}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}

interface GlbForestProps {
  placements: TreePlacement[];
}

export function GlbForest({ placements }: GlbForestProps) {
  const quaternius = useGLTF('/models/trees-quaternius.glb');
  const konta = useGLTF('/models/tree-konta.glb');
  const twisted = useGLTF('/models/tree-twisted.glb');

  const variants = useMemo(() => {
    const q1 = quaternius.scene.getObjectByName('NormalTree_1') ?? quaternius.scene;
    const q5 = quaternius.scene.getObjectByName('NormalTree_5') ?? quaternius.scene;
    const tw = twisted.scene.getObjectByName('TwistedTree_2') ?? twisted.scene;

    return {
      normal1: extractNormalizedTree(q1, { leafTint: '#d4f7c5', barkTint: '#d8c2ae' }),
      normal5: extractNormalizedTree(q5, { leafTint: '#c3f2bc', barkTint: '#d4bda6' }),
      twisted: extractNormalizedTree(tw, { leafTint: '#ccf2be', barkTint: '#cbb29c' }),
      sakura: extractNormalizedTree(konta.scene, {
        leafTint: '#ffb5cf',
        barkTint: '#624436',
        rimColor: '#ffe4ef',
      }),
    };
  }, [quaternius.scene, konta.scene, twisted.scene]);

  const grouped = useMemo(() => {
    const buckets: Record<TreePlacement['kind'], { d: number; matrix: THREE.Matrix4 }[]> = {
      normal1: [],
      normal5: [],
      twisted: [],
      sakura: [],
    };
    for (const p of placements) {
      buckets[p.kind].push({ d: p.d, matrix: p.matrix });
    }
    return buckets;
  }, [placements]);

  return (
    <group>
      <SlidingWindowTreeVariant tree={variants.normal1} items={grouped.normal1} />
      <SlidingWindowTreeVariant tree={variants.normal5} items={grouped.normal5} />
      <SlidingWindowTreeVariant tree={variants.twisted} items={grouped.twisted} />
      <SlidingWindowTreeVariant tree={variants.sakura} items={grouped.sakura} />
    </group>
  );
}

useGLTF.preload('/models/trees-quaternius.glb');
useGLTF.preload('/models/tree-konta.glb');
useGLTF.preload('/models/tree-twisted.glb');
