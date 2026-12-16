import { Flame, Mouse, Play, RotateCw, Trophy, Zap } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { formatClockMinSec } from '../engine/physics';
import type { CourseData } from '../types/course';

interface LobbyOverlayProps {
  course: CourseData;
}

export function LobbyOverlay({ course }: LobbyOverlayProps) {
  const riderWeightKg = useGameStore((s) => s.riderWeightKg);
  const ftpWatts = useGameStore((s) => s.ftpWatts);
  const ghostOptions = useGameStore((s) => s.ghostOptions);
  const selectedGhostId = useGameStore((s) => s.selectedGhostId);
  const personalPr = useGameStore((s) => s.personalPr);
  const setRiderWeightKg = useGameStore((s) => s.setRiderWeightKg);
  const setFtpWatts = useGameStore((s) => s.setFtpWatts);
  const setSelectedGhostId = useGameStore((s) => s.setSelectedGhostId);
  const startRace = useGameStore((s) => s.startRace);

  const wKg = (ftpWatts / riderWeightKg).toFixed(2);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-slate-950/45 via-slate-950/30 to-slate-950/70 p-4 sm:p-6">
      <div className="hud-glass w-full max-w-3xl rounded-3xl p-6 sm:p-8 text-white">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold tracking-widest text-emerald-300 uppercase">
              5~6월 벚꽃 · 신록 에디션 · REAL .FIT GPS COURSE
            </p>
            <h1 className="font-display mt-1 text-3xl sm:text-4xl font-black tracking-tight text-white">
              {course.meta.title}
            </h1>
            <p className="mt-1 text-sm text-slate-300">{course.meta.subtitle}</p>
          </div>
          <div className="flex gap-3 text-right">
            <div className="rounded-2xl bg-white/8 px-3.5 py-2">
              <div className="text-[11px] font-medium text-slate-300">거리</div>
              <div className="font-telemetry text-lg font-extrabold text-white">
                {(course.meta.totalDistance / 1000).toFixed(2)}
                <span className="ml-0.5 text-xs font-normal text-slate-300">km</span>
              </div>
            </div>
            <div className="rounded-2xl bg-white/8 px-3.5 py-2">
              <div className="text-[11px] font-medium text-slate-300">획득고도</div>
              <div className="font-telemetry text-lg font-extrabold text-emerald-300">
                +{Math.round(course.meta.elevationGain)}
                <span className="ml-0.5 text-xs font-normal text-slate-300">m</span>
              </div>
            </div>
            <div className="rounded-2xl bg-white/8 px-3.5 py-2">
              <div className="text-[11px] font-medium text-slate-300">평균 / 최대</div>
              <div className="font-telemetry text-lg font-extrabold text-amber-300">
                {course.meta.avgGrade}%{' '}
                <span className="text-xs font-bold text-rose-300">/ {course.meta.maxGrade}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-column setup */}
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Left: Ghost Selection */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                대결할 고스트 페이서 선택
              </span>
              {personalPr && (
                <span className="text-[11px] font-semibold text-pink-300">
                  내 PR: {formatClockMinSec(personalPr.finishTimeSec)}
                </span>
              )}
            </div>
            <div className="space-y-2">
              {ghostOptions.map((g) => {
                const selected = g.id === selectedGhostId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    id={`ghost-option-${g.id}`}
                    onClick={() => setSelectedGhostId(g.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                      selected
                        ? 'border-white/70 bg-white/16 shadow-lg'
                        : 'border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: g.color, boxShadow: `0 0 10px ${g.color}` }}
                      />
                      <div>
                        <div className="text-sm font-bold text-white">{g.label}</div>
                        <div className="text-[11px] text-slate-300">
                          평균 약 {g.avgPowerHint}W 페이싱
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-telemetry text-base font-extrabold text-white">
                        {formatClockMinSec(g.targetTimeSec)}
                      </div>
                      <div
                        className="text-[10px] font-bold uppercase tracking-wide"
                        style={{ color: g.color }}
                      >
                        {g.badge}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Rider Physical Setup + Mouse Guide */}
          <div className="flex flex-col justify-between gap-4">
            <div className="rounded-2xl bg-white/6 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  라이더 피지컬 세팅
                </span>
                <span className="font-telemetry rounded-lg bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                  FTP {wKg} W/kg
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-200">
                    <span>라이더 체중 (자전거 8kg 포함 물리)</span>
                    <span className="font-telemetry font-bold text-white">{riderWeightKg} kg</span>
                  </div>
                  <input
                    id="slider-weight"
                    type="range"
                    min={50}
                    max={100}
                    step={1}
                    value={riderWeightKg}
                    onChange={(e) => setRiderWeightKg(Number(e.target.value))}
                    className="mt-1.5 w-full accent-emerald-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-200">
                    <span>기준 FTP (스태미나 회복·소모 경계)</span>
                    <span className="font-telemetry font-bold text-white">{ftpWatts} W</span>
                  </div>
                  <input
                    id="slider-ftp"
                    type="range"
                    min={160}
                    max={360}
                    step={5}
                    value={ftpWatts}
                    onChange={(e) => setFtpWatts(Number(e.target.value))}
                    className="mt-1.5 w-full accent-amber-400"
                  />
                </div>
              </div>
            </div>

            {/* Mouse Gameplay Control Card */}
            <div className="rounded-2xl bg-slate-900/65 p-4 text-xs">
              <div className="mb-2 font-bold uppercase tracking-wider text-slate-300">
                마우스 플레이 조작법
              </div>
              <div className="space-y-2 text-slate-200">
                <div className="flex items-center gap-2.5">
                  <Mouse className="h-4 w-4 shrink-0 text-sky-300" />
                  <span>
                    <strong className="text-white">마우스 휠 스크롤:</strong> 순항 페이스 출력 조절 (±10W)
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Flame className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>
                    <strong className="text-white">좌클릭 홀드:</strong> 스탠딩 댄싱 어택 (+185W, 스태미나 소모)
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <RotateCw className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span>
                    <strong className="text-white">우클릭 드래그:</strong> 주변 경관 둘러보기 ·{' '}
                    <strong className="text-white">C키:</strong> 카메라 전환
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Start CTA */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Zap className="h-4 w-4 text-amber-300" />
            <span>
              스태미나(`W'`)를 0%까지 쓰면 5초간 탈진(봉크)됩니다. 경사도에 맞춰 밀당하세요!
            </span>
          </div>
          <button
            type="button"
            id="btn-start-ride"
            onClick={startRace}
            className="font-display flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 px-8 py-3.5 text-lg font-black text-slate-950 shadow-xl shadow-emerald-500/25 transition hover:scale-[1.02] hover:brightness-110 active:scale-[0.99]"
          >
            <Play className="h-5 w-5 fill-slate-950" />
            남산 업힐 출발 (START)
          </button>
        </div>
      </div>
    </div>
  );
}
