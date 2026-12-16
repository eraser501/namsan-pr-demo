import { useEffect, useRef } from 'react';
import { useGameStore } from './store/useGameStore';
import { NamsanCanvas } from './scene/NamsanCanvas';
import { LobbyOverlay } from './components/LobbyOverlay';
import { RidingHud } from './components/RidingHud';
import { FinishModal } from './components/FinishModal';

export default function App() {
  const course = useGameStore((s) => s.course);
  const loadError = useGameStore((s) => s.loadError);
  const phase = useGameStore((s) => s.phase);
  const loadCourse = useGameStore((s) => s.loadCourse);

  const rightDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  // Global keyboard shortcuts (C / 1-4 camera, Space pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useGameStore.getState();
      if (store.phase !== 'riding' && store.phase !== 'countdown') return;

      if (e.code === 'KeyC') {
        store.cycleCameraMode();
      } else if (e.key === '1') {
        store.setCameraMode('chase');
      } else if (e.key === '2') {
        store.setCameraMode('low');
      } else if (e.key === '3') {
        store.setCameraMode('side');
      } else if (e.key === '4') {
        store.setCameraMode('pov');
      } else if (e.code === 'Space') {
        e.preventDefault();
        store.togglePause();
      }
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        useGameStore.getState().setAttacking(false);
      }
      if (e.button === 2) {
        rightDragRef.current.active = false;
        useGameStore.getState().setOrbitDrag(false);
      }
    };

    const onWindowBlur = () => {
      useGameStore.getState().setAttacking(false);
      rightDragRef.current.active = false;
      useGameStore.getState().setOrbitDrag(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, []);

  const handleWheel = (e: React.WheelEvent) => {
    const store = useGameStore.getState();
    if (store.phase !== 'riding') return;
    const step = e.shiftKey ? 30 : 10;
    const delta = e.deltaY < 0 ? step : -step;
    store.adjustCruiseWatts(delta);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const store = useGameStore.getState();
    if (store.phase !== 'riding') return;

    if (e.button === 0) {
      store.setAttacking(true);
    } else if (e.button === 2) {
      rightDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      store.setOrbitDrag(true);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!rightDragRef.current.active) return;
    const dx = e.clientX - rightDragRef.current.lastX;
    const dy = e.clientY - rightDragRef.current.lastY;
    rightDragRef.current.lastX = e.clientX;
    rightDragRef.current.lastY = e.clientY;
    useGameStore.getState().addOrbitDelta(-dx * 0.006, dy * 0.004);
  };

  if (loadError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 p-6 text-center text-white">
        <div className="hud-glass max-w-md rounded-2xl p-6">
          <h1 className="text-lg font-bold text-rose-400">코스 데이터 로드 실패</h1>
          <p className="mt-2 text-sm text-slate-300">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-white">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-emerald-400 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-300">
            남산 .fit 3D 코스 및 스냅샷 불러오는 중...
          </p>
        </div>
      </div>
    );
  }

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-slate-950"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-viewport 3D Namsan World */}
      <div className="absolute inset-0">
        <NamsanCanvas course={course} />
      </div>

      {/* Phase-specific Overlays */}
      {phase === 'lobby' && <LobbyOverlay course={course} />}
      {(phase === 'countdown' || phase === 'riding') && <RidingHud course={course} />}
      {phase === 'finished' && <FinishModal course={course} />}
    </main>
  );
}
