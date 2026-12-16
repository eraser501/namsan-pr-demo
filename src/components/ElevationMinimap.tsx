import { useMemo } from 'react';
import { Camera } from 'lucide-react';
import type { CourseData, CourseLandmark } from '../types/course';
import { useGameStore } from '../store/useGameStore';

interface ElevationMinimapProps {
  course: CourseData;
}

export function ElevationMinimap({ course }: ElevationMinimapProps) {
  const distance = useGameStore((s) => s.distance);
  const ghostDistance = useGameStore((s) => s.ghostDistance);
  const selectedGhostId = useGameStore((s) => s.selectedGhostId);
  const ghostOptions = useGameStore((s) => s.ghostOptions);
  const jumpToDistance = useGameStore((s) => s.jumpToDistance);

  const activeGhost = ghostOptions.find((g) => g.id === selectedGhostId) ?? ghostOptions[0];

  const { pathD, fillD, minY, maxY, totalD } = useMemo(() => {
    const pts = course.points;
    const total = course.meta.totalDistance;
    const ys = pts.map((p) => p.y);
    const min = Math.min(...ys);
    const max = Math.max(...ys, min + 10);

    const W = 520;
    const H = 64;
    const padTop = 8;
    const padBot = 6;
    const innerH = H - padTop - padBot;

    const toX = (d: number) => (d / total) * W;
    const toY = (y: number) => H - padBot - ((y - min) / (max - min)) * innerH;

    const lineCoords = pts.map((p) => `${toX(p.d).toFixed(1)},${toY(p.y).toFixed(1)}`);
    const linePath = `M ${lineCoords.join(' L ')}`;
    const areaPath = `${linePath} L ${W},${H} L 0,${H} Z`;

    return { pathD: linePath, fillD: areaPath, minY: min, maxY: max, totalD: total };
  }, [course]);

  const toPctX = (d: number) => `${Math.max(0, Math.min(100, (d / totalD) * 100))}%`;
  const getYNorm = (d: number) => {
    let closest = course.points[0];
    let best = Infinity;
    for (const p of course.points) {
      const diff = Math.abs(p.d - d);
      if (diff < best) {
        best = diff;
        closest = p;
      }
    }
    return (closest.y - minY) / Math.max(1, maxY - minY);
  };

  const handleLandmarkClick = (lm: CourseLandmark) => {
    jumpToDistance(lm.d, lm);
  };

  const playerYNorm = getYNorm(distance);
  const ghostYNorm = getYNorm(ghostDistance);

  return (
    <div
      className="hud-glass pointer-events-auto rounded-2xl px-3.5 py-2.5"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-bold text-slate-200">
          남산 고도 단면도 ·{' '}
          <span className="font-normal text-slate-400">카메라 핀 클릭 시 해당 스냅샷 구간 점프</span>
        </span>
        <span className="font-telemetry text-slate-300">
          {(distance / 1000).toFixed(2)} / {(totalD / 1000).toFixed(2)} km
        </span>
      </div>

      <div className="relative h-16 w-full select-none">
        <svg viewBox="0 0 520 64" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="namsan-elev-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.48" />
              <stop offset="45%" stopColor="#eab308" stopOpacity="0.48" />
              <stop offset="76%" stopColor="#f97316" stopOpacity="0.58" />
              <stop offset="90%" stopColor="#ec4899" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.55" />
            </linearGradient>
          </defs>

          {/* Sector vertical dashed dividers */}
          {course.sectors.slice(1).map((sec) => {
            const x = (sec.startDistance / totalD) * 520;
            return (
              <line
                key={sec.id}
                x1={x}
                y1={2}
                x2={x}
                y2={62}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          <path d={fillD} fill="url(#namsan-elev-grad)" />
          <path d={pathD} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.2" />
        </svg>

        {/* Clickable 9 Namsan Snapshot Camera Pins */}
        {course.landmarks.map((lm) => {
          const yN = (lm.y - minY) / Math.max(1, maxY - minY);
          const passed = distance >= lm.d - 15;
          return (
            <button
              key={lm.id}
              type="button"
              id={`minimap-pin-${lm.order}`}
              title={`#${lm.order} ${lm.title} (${Math.round(lm.d)}m) — 클릭하여 이동`}
              onClick={() => handleLandmarkClick(lm)}
              className={`group absolute -translate-x-1/2 translate-y-1/2 rounded-full border p-0.5 transition hover:z-20 hover:scale-125 ${
                passed
                  ? 'border-pink-300 bg-pink-500/85 text-white'
                  : 'border-white/50 bg-slate-900/85 text-slate-200 hover:border-pink-300 hover:bg-pink-500'
              }`}
              style={{
                left: toPctX(lm.d),
                bottom: `${Math.round(10 + yN * 74)}%`,
              }}
            >
              <Camera className="h-2.5 w-2.5" />
            </button>
          );
        })}

        {/* Ghost Pacer Dot */}
        {activeGhost && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-md"
            style={{
              width: 10,
              height: 10,
              backgroundColor: activeGhost.color,
              left: toPctX(ghostDistance),
              bottom: `${Math.round(10 + ghostYNorm * 74)}%`,
            }}
          />
        )}

        {/* Player Dot */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-rose-500 shadow-[0_0_12px_#f43f5e]"
          style={{
            width: 13,
            height: 13,
            left: toPctX(distance),
            bottom: `${Math.round(10 + playerYNorm * 74)}%`,
          }}
        />
      </div>
    </div>
  );
}
