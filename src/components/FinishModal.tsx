import { Award, Home, RotateCcw, Trophy } from 'lucide-react';
import type { CourseData } from '../types/course';
import { useGameStore } from '../store/useGameStore';
import { formatTime } from '../engine/physics';
import { getLandmarkImageUrl } from '../assets/landmarkImages';

interface FinishModalProps {
  course: CourseData;
}

export function FinishModal({ course }: FinishModalProps) {
  const elapsedTime = useGameStore((s) => s.elapsedTime);
  const avgPower = useGameStore((s) => s.avgPower);
  const maxPower = useGameStore((s) => s.maxPower);
  const riderWeightKg = useGameStore((s) => s.riderWeightKg);
  const isNewPr = useGameStore((s) => s.isNewPr);
  const ghostGapSec = useGameStore((s) => s.ghostGapSec);
  const sectorSplits = useGameStore((s) => s.sectorSplits);
  const selectedGhostId = useGameStore((s) => s.selectedGhostId);
  const ghostOptions = useGameStore((s) => s.ghostOptions);
  const retryWithPersonalPr = useGameStore((s) => s.retryWithPersonalPr);
  const resetToLobby = useGameStore((s) => s.resetToLobby);

  const activeGhost = ghostOptions.find((g) => g.id === selectedGhostId) ?? ghostOptions[0];
  const wKg = (avgPower / Math.max(45, riderWeightKg)).toFixed(2);
  const beatGhost = ghostGapSec <= 0;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="animate-pop-in hud-glass w-full max-w-xl overflow-hidden rounded-3xl text-white">
        {/* Finish Snapshot Header Banner */}
        <div className="relative h-36 w-full overflow-hidden">
          <img
            src={getLandmarkImageUrl(9)}
            alt="남산 정상 05번 버스정류장 피니시"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/20" />
          <div className="absolute bottom-3 left-6 right-6 flex items-end justify-between">
            <div>
              {isNewPr ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-pink-500 px-3 py-0.5 text-xs font-black text-white shadow-lg">
                  <Trophy className="h-3.5 w-3.5" /> NEW PERSONAL RECORD!
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-3 py-0.5 text-xs font-black text-slate-950">
                  <Award className="h-3.5 w-3.5" /> NAMSAN SUMMIT FINISHED
                </span>
              )}
              <h2 className="font-display mt-1 text-2xl sm:text-3xl font-black text-white">
                {course.meta.title} 완주 인증
              </h2>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-300">완주 기록</div>
              <div className="font-telemetry text-3xl font-black text-emerald-300">
                {formatTime(elapsedTime)}
              </div>
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="p-6">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white/8 p-3 text-center">
              <div className="text-[11px] text-slate-300">평균 파워</div>
              <div className="font-telemetry mt-0.5 text-xl font-black text-white">
                {avgPower}
                <span className="ml-0.5 text-xs font-normal text-slate-300">W</span>
              </div>
              <div className="font-telemetry text-[11px] font-bold text-emerald-300">
                {wKg} W/kg
              </div>
            </div>
            <div className="rounded-2xl bg-white/8 p-3 text-center">
              <div className="text-[11px] text-slate-300">최대 파워</div>
              <div className="font-telemetry mt-0.5 text-xl font-black text-amber-300">
                {maxPower}
                <span className="ml-0.5 text-xs font-normal text-slate-300">W</span>
              </div>
              <div className="text-[11px] text-slate-400">댄싱 스프린트</div>
            </div>
            <div className="rounded-2xl bg-white/8 p-3 text-center">
              <div className="text-[11px] text-slate-300">
                {activeGhost ? activeGhost.badge : '고스트'} 결과
              </div>
              <div
                className={`font-telemetry mt-0.5 text-xl font-black ${
                  beatGhost ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {beatGhost
                  ? `-${Math.abs(ghostGapSec).toFixed(1)}s`
                  : `+${ghostGapSec.toFixed(1)}s`}
              </div>
              <div className="text-[11px] text-slate-300">
                {beatGhost ? '고스트 격파!' : '아쉬운 추격'}
              </div>
            </div>
          </div>

          {/* Sector Splits Table */}
          {sectorSplits.length > 0 && (
            <div className="mt-4 rounded-2xl bg-slate-900/65 p-3.5">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                구간별 스플릿 타임
              </div>
              <div className="space-y-1.5 text-xs">
                {sectorSplits.map((sp) => (
                  <div
                    key={sp.sectorId}
                    className="flex items-center justify-between border-b border-white/6 pb-1.5 last:border-0 last:pb-0"
                  >
                    <span className="font-medium text-slate-200">{sp.sectorName}</span>
                    <div className="flex items-center gap-3 font-telemetry">
                      <span className="text-slate-400">{sp.avgPower}W</span>
                      <span className="font-bold text-white">{formatTime(sp.playerTimeSec)}</span>
                      <span
                        className={`w-16 text-right font-bold ${
                          sp.deltaSec <= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {sp.deltaSec <= 0
                          ? `-${Math.abs(sp.deltaSec).toFixed(1)}s`
                          : `+${sp.deltaSec.toFixed(1)}s`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isNewPr && (
            <p className="mt-3 text-center text-xs font-medium text-pink-300">
              방금 주행한 궤적이 내 PR 고스트로 저장되었습니다. 재도전하면 방금의 나와 승부합니다!
            </p>
          )}

          {/* Action Buttons */}
          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              id="btn-finish-lobby"
              onClick={resetToLobby}
              className="flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-5 py-3 text-sm font-bold text-slate-200 transition hover:bg-white/15"
            >
              <Home className="h-4 w-4" />
              로비로 돌아가기
            </button>
            <button
              type="button"
              id="btn-retry-pr"
              onClick={retryWithPersonalPr}
              className="font-display flex items-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 text-sm font-black text-white shadow-lg shadow-rose-500/25 transition hover:brightness-110"
            >
              <RotateCcw className="h-4 w-4" />
              {isNewPr ? '방금 내 PR 고스트와 재대결!' : '다시 도전 (Retry)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
