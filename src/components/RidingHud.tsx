import {
  Camera,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Heart,
  Home,
  MapPin,
  Pause,
  Play,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { CameraMode, CourseData } from '../types/course';
import { useGameStore } from '../store/useGameStore';
import { formatTime, isDistanceInZones } from '../engine/physics';
import { ElevationMinimap } from './ElevationMinimap';
import { getLandmarkImageUrl } from '../assets/landmarkImages';

interface RidingHudProps {
  course: CourseData;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: '3인칭 추적',
  low: '로우 액션',
  side: '측면 드론',
  pov: '1인칭 POV',
};

function getGradeColorClass(grade: number): string {
  if (grade >= 9.5) return 'text-rose-400';
  if (grade >= 7.0) return 'text-orange-400';
  if (grade >= 4.0) return 'text-amber-300';
  return 'text-emerald-300';
}

export function RidingHud({ course }: RidingHudProps) {
  const phase = useGameStore((s) => s.phase);
  const countdownValue = useGameStore((s) => s.countdownValue);
  const controlMode = useGameStore((s) => s.controlMode);
  const simSpeed = useGameStore((s) => s.simSpeed);
  const cruiseWatts = useGameStore((s) => s.cruiseWatts);
  const ftpWatts = useGameStore((s) => s.ftpWatts);
  const riderWeightKg = useGameStore((s) => s.riderWeightKg);
  const isAttacking = useGameStore((s) => s.isAttacking);
  const staminaPct = useGameStore((s) => s.staminaPct);
  const bonkRemainingSec = useGameStore((s) => s.bonkRemainingSec);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const showRoadsideSnapshots = useGameStore((s) => s.showRoadsideSnapshots);
  const isPaused = useGameStore((s) => s.isPaused);

  const distance = useGameStore((s) => s.distance);
  const elapsedTime = useGameStore((s) => s.elapsedTime);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const displayedPower = useGameStore((s) => s.displayedPower);
  const cadenceRpm = useGameStore((s) => s.cadenceRpm);
  const heartRateBpm = useGameStore((s) => s.heartRateBpm);
  const currentGrade = useGameStore((s) => s.currentGrade);
  const altitude = useGameStore((s) => s.altitude);
  const isDancing = useGameStore((s) => s.isDancing);
  const ghostGapSec = useGameStore((s) => s.ghostGapSec);
  const selectedGhostId = useGameStore((s) => s.selectedGhostId);
  const ghostOptions = useGameStore((s) => s.ghostOptions);
  const sectorBanner = useGameStore((s) => s.sectorBanner);
  const landmarkToast = useGameStore((s) => s.landmarkToast);

  const setControlMode = useGameStore((s) => s.setControlMode);
  const setSimSpeed = useGameStore((s) => s.setSimSpeed);
  const setCruiseWatts = useGameStore((s) => s.setCruiseWatts);
  const cycleCameraMode = useGameStore((s) => s.cycleCameraMode);
  const toggleRoadsideSnapshots = useGameStore((s) => s.toggleRoadsideSnapshots);
  const togglePause = useGameStore((s) => s.togglePause);
  const resetToLobby = useGameStore((s) => s.resetToLobby);

  const activeGhost = ghostOptions.find((g) => g.id === selectedGhostId) ?? ghostOptions[0];
  const remainingMeters = Math.max(0, course.meta.totalDistance - distance);
  const wKg = (displayedPower / Math.max(45, riderWeightKg)).toFixed(2);
  const isAhead = ghostGapSec <= 0;

  // Contextual Namsan environment callout badge
  const envBadge = (() => {
    if (isDistanceInZones(distance, course.environmentZones.stoneWallLeft)) {
      return '한양도성 돌담성벽 구간';
    }
    if (isDistanceInZones(distance, course.environmentZones.overlookVistaLeft)) {
      return '왼편 서울 · 한강 파노라마 뷰';
    }
    if (distance >= 1180) {
      return '전방 N서울타워 조망 구간';
    }
    if (isDistanceInZones(distance, course.environmentZones.cherryBlossomClusters)) {
      return '5~6월 벚꽃 · 신록 터널';
    }
    return '남산공원길 업힐';
  })();

  const isLowStamina = controlMode === 'arcade' && (staminaPct < 18 || bonkRemainingSec > 0);
  const staminaBarColor =
    bonkRemainingSec > 0
      ? 'bg-rose-500'
      : staminaPct < 25
        ? 'bg-orange-400'
        : isAttacking
          ? 'bg-amber-300'
          : 'bg-emerald-400';

  const stopMouse = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Game Juice Overlay: Speed Streaks during Dancing Attack */}
      {phase === 'riding' && isAttacking && bonkRemainingSec <= 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {[8, 16, 84, 92, 5, 95].map((leftPct, idx) => (
            <div
              key={idx}
              className="speed-line absolute top-0 w-0.5 bg-gradient-to-b from-transparent via-amber-200/70 to-transparent"
              style={{
                left: `${leftPct}%`,
                height: `${18 + (idx % 3) * 8}%`,
                animationDelay: `${idx * 0.08}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Game Juice Overlay: Low Stamina / Bonk Red Heartbeat Vignette */}
      {phase === 'riding' && isLowStamina && (
        <div
          className="animate-bonk-vignette pointer-events-none fixed inset-0"
          style={{
            boxShadow: 'inset 0 0 110px 26px rgba(225, 29, 72, 0.55)',
          }}
        />
      )}

      {/* Countdown Center Display */}
      {phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div key={countdownValue} className="animate-pop-in text-center">
            <div className="font-display text-8xl sm:text-9xl font-black tracking-tight text-white drop-shadow-[0_12px_30px_rgba(0,0,0,0.65)]">
              {countdownValue > 0 ? countdownValue : 'GO!'}
            </div>
            <p className="mt-2 rounded-full bg-slate-950/75 px-5 py-1.5 text-sm font-bold text-emerald-300 backdrop-blur-md">
              마우스 휠로 페이스 조절 · 좌클릭 홀드로 댄싱 어택 준비!
            </p>
          </div>
        </div>
      )}

      {/* TOP BAR */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Top-Left: Course Location & Environment Tag */}
        <div className="hud-glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2">
          <MapPin className="h-4 w-4 text-pink-400" />
          <div>
            <div className="text-xs font-extrabold text-white">{envBadge}</div>
            <div className="font-telemetry text-[11px] text-slate-300">
              고도 {Math.round(altitude)}m · 남산공원길
            </div>
          </div>
        </div>

        {/* Top-Center: Race Timer, Remaining Distance & Ghost Gap */}
        <div className="hud-glass flex items-center gap-4 rounded-2xl px-5 py-2.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">TIME</div>
            <div className="font-telemetry text-xl sm:text-2xl font-extrabold text-white">
              {formatTime(elapsedTime)}
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">남은 거리</div>
            <div className="font-telemetry text-xl sm:text-2xl font-extrabold text-white">
              {remainingMeters >= 1000
                ? `${(remainingMeters / 1000).toFixed(2)}km`
                : `${Math.round(remainingMeters)}m`}
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div className="min-w-[126px]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {activeGhost ? activeGhost.badge : 'GHOST'} 대비
            </div>
            <div
              className={`font-telemetry inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-base font-black ${
                isAhead
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {isAhead
                ? `-${Math.abs(ghostGapSec).toFixed(1)}s 우세`
                : `+${ghostGapSec.toFixed(1)}s 열세`}
            </div>
          </div>
        </div>

        {/* Top-Right: Live Slope & Quick Toolbar */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {/* Live Grade Pill */}
            <div className="hud-glass flex items-center gap-2 rounded-2xl px-4 py-2">
              <TrendingUp className={`h-5 w-5 ${getGradeColorClass(currentGrade)}`} />
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-400">경사도</div>
                <div className={`font-telemetry text-2xl font-black leading-none ${getGradeColorClass(currentGrade)}`}>
                  {currentGrade.toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Action Toolbar */}
            <div
              className="hud-glass pointer-events-auto flex items-center gap-1 rounded-2xl p-1.5"
              onMouseDown={stopMouse}
            >
              <button
                type="button"
                id="btn-cycle-camera"
                onClick={cycleCameraMode}
                title="카메라 뷰 전환 (C)"
                className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-white/15"
              >
                <Camera className="h-3.5 w-3.5 text-sky-300" />
                <span className="hidden sm:inline">{CAMERA_LABELS[cameraMode]}</span>
              </button>

              <button
                type="button"
                id="btn-toggle-snapshots"
                onClick={toggleRoadsideSnapshots}
                title="도로변 3D 스냅샷 안내판 표시/숨김"
                className={`rounded-xl p-1.5 transition ${
                  showRoadsideSnapshots
                    ? 'bg-pink-500/25 text-pink-200 hover:bg-pink-500/35'
                    : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                {showRoadsideSnapshots ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>

              <button
                type="button"
                id="btn-toggle-mode"
                onClick={() => setControlMode(controlMode === 'arcade' ? 'free' : 'arcade')}
                title="아케이드 게임 모드 ↔ 자유 시뮬레이션 모드"
                className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                  controlMode === 'free'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-200 hover:bg-white/15'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                <span className="hidden md:inline">
                  {controlMode === 'arcade' ? '게임 모드' : '자유 시뮬'}
                </span>
              </button>

              <button
                type="button"
                id="btn-toggle-pause"
                onClick={togglePause}
                title="일시정지 (Space)"
                className="rounded-xl p-1.5 text-slate-200 transition hover:bg-white/15"
              >
                {isPaused ? <Play className="h-4 w-4 text-emerald-300" /> : <Pause className="h-4 w-4" />}
              </button>

              <button
                type="button"
                id="btn-return-lobby"
                onClick={resetToLobby}
                title="로비로 돌아가기"
                className="rounded-xl p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              >
                <Home className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Real Namsan Snapshot Checkpoint Card Toast */}
          {landmarkToast && (
            <div
              key={landmarkToast.landmark.id}
              className="animate-toast-in hud-glass mt-3 w-72 overflow-hidden rounded-2xl shadow-2xl"
            >
              <div className="relative h-32 w-full overflow-hidden bg-slate-900">
                <img
                  src={getLandmarkImageUrl(landmarkToast.landmark.order)}
                  alt={landmarkToast.landmark.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                <span className="absolute left-2.5 top-2 rounded-lg bg-pink-500/90 px-2 py-0.5 text-[10px] font-black text-white shadow">
                  POINT #{landmarkToast.landmark.order} · {landmarkToast.landmark.tag}
                </span>
                <span className="font-telemetry absolute right-2.5 top-2 rounded-lg bg-slate-950/80 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  {landmarkToast.landmark.grade.toFixed(1)}%
                </span>
                <div className="absolute bottom-2 left-2.5 right-2.5">
                  <div className="text-sm font-black text-white drop-shadow">
                    {landmarkToast.landmark.title}
                  </div>
                </div>
              </div>
              <div className="px-3 py-2 text-[11px] text-slate-200">
                {landmarkToast.landmark.subtitle}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CENTER-TOP SECTOR SPLIT BANNER */}
      {sectorBanner && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-30 -translate-x-1/2">
          <div className="animate-pop-in hud-glass flex items-center gap-3 rounded-2xl border border-emerald-400/40 px-5 py-2.5 shadow-2xl">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <div>
              <div className="text-xs font-extrabold tracking-wide text-emerald-300">
                {sectorBanner.sectorName} 통과!
              </div>
              <div className="font-telemetry text-sm font-bold text-white">
                누적 {formatTime(sectorBanner.timeSec)} · 고스트 대비{' '}
                <span className={sectorBanner.deltaSec <= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                  {sectorBanner.deltaSec <= 0
                    ? `-${Math.abs(sectorBanner.deltaSec).toFixed(1)}초 ▲`
                    : `+${sectorBanner.deltaSec.toFixed(1)}초 ▼`}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BONK / OVERHEAT WARNING BANNER */}
      {phase === 'riding' && bonkRemainingSec > 0 && (
        <div className="pointer-events-none fixed left-1/2 top-36 z-30 -translate-x-1/2">
          <div className="rounded-2xl border border-rose-400/60 bg-rose-950/85 px-5 py-2 text-center shadow-2xl backdrop-blur-md">
            <div className="text-sm font-black text-rose-300">
              젖산 폭발 (봉크)! 강제 회복 주행 중
            </div>
            <div className="font-telemetry text-xs font-bold text-white">
              {bonkRemainingSec.toFixed(1)}초 후 어택 잠금 해제
            </div>
          </div>
        </div>
      )}

      {/* PAUSE INDICATOR */}
      {isPaused && phase === 'riding' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs">
          <div className="hud-glass rounded-3xl px-8 py-6 text-center">
            <div className="font-display text-2xl font-black text-white">일시정지</div>
            <button
              type="button"
              onClick={togglePause}
              className="mt-4 rounded-xl bg-emerald-400 px-6 py-2.5 text-sm font-black text-slate-950 hover:brightness-110"
            >
              이어서 오르기
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM COCKPIT */}
      <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-12">
        {/* Bottom-Left: Power, Speed, Cadence, HR & Anaerobic Stamina W' */}
        <div
          className="hud-glass pointer-events-auto rounded-2xl p-4 lg:col-span-5"
          onMouseDown={stopMouse}
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  POWER
                </span>
                {isDancing && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                    <Flame className="h-3 w-3" />
                    {isAttacking ? 'DANCING ATTACK!' : 'STANDING CLIMB'}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-telemetry text-4xl sm:text-5xl font-black leading-none text-white">
                  {displayedPower}
                </span>
                <span className="text-sm font-bold text-slate-300">W</span>
                <span className="font-telemetry ml-1 rounded-lg bg-white/10 px-2 py-0.5 text-xs font-bold text-emerald-300">
                  {wKg} W/kg
                </span>
              </div>
            </div>

            <div className="flex gap-3.5 text-right">
              <div>
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-slate-400">
                  <Gauge className="h-3 w-3" /> 속도
                </div>
                <div className="font-telemetry text-lg font-extrabold text-white">
                  {speedKmh.toFixed(1)}
                  <span className="ml-0.5 text-[10px] font-normal text-slate-400">km/h</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400">케이던스</div>
                <div className="font-telemetry text-lg font-extrabold text-sky-300">
                  {Math.round(cadenceRpm)}
                  <span className="ml-0.5 text-[10px] font-normal text-slate-400">rpm</span>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-slate-400">
                  <Heart className="h-3 w-3 text-rose-400" /> 심박
                </div>
                <div className="font-telemetry text-lg font-extrabold text-rose-300">
                  {Math.round(heartRateBpm)}
                </div>
              </div>
            </div>
          </div>

          {/* Stamina Bar (Arcade Mode) or Free Simulation Slider */}
          {controlMode === 'arcade' ? (
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-200">
                  무산소 스태미나 (W&apos;){' '}
                  <span className="font-normal text-slate-400">
                    · 순항 목표{' '}
                    <strong className="font-telemetry text-white">{cruiseWatts}W</strong> (FTP{' '}
                    {ftpWatts}W)
                  </span>
                </span>
                <span className="font-telemetry font-extrabold text-white">
                  {Math.round(staminaPct)}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${staminaBarColor}`}
                  style={{ width: `${Math.max(0, Math.min(100, staminaPct))}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <span>
                  <strong className="text-sky-300">휠 ↑↓</strong> 순항 페이스 ·{' '}
                  <strong className="text-rose-300">좌클릭 홀드</strong> 댄싱 어택 (+185W) ·{' '}
                  <strong className="text-emerald-300">우클릭 드래그</strong> 시점
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-300">자유 시뮬레이션 컨트롤</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 5].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSimSpeed(sp)}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        simSpeed === sp
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={80}
                  max={650}
                  step={10}
                  value={cruiseWatts}
                  onChange={(e) => setCruiseWatts(Number(e.target.value))}
                  className="flex-1 accent-amber-400"
                />
                <div className="flex gap-1">
                  {[160, 240, 320, 480].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setCruiseWatts(w)}
                      className="rounded-lg bg-white/10 px-2 py-1 font-telemetry text-[11px] font-bold text-white hover:bg-white/20"
                    >
                      {w}W
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Right: Interactive Elevation Minimap with 9 Snapshot Pins */}
        <div className="lg:col-span-7">
          <ElevationMinimap course={course} />
        </div>
      </div>
    </div>
  );
}
