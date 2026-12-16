import { create } from 'zustand';
import type {
  CameraMode,
  ControlMode,
  CourseData,
  CourseLandmark,
  GamePhase,
  GhostId,
  GhostOption,
  GhostSample,
  SavedPrRecord,
  SectorSplit,
} from '../types/course';
import {
  buildGhostOptions,
  sampleCourseAtDistance,
  sampleGhostDistanceAtTime,
  sampleGhostTimeAtDistance,
  stepCyclingPhysics,
} from '../engine/physics';

const PR_STORAGE_KEY = 'namsan_pr_maker_personal_pr_v1';

function loadPersonalPr(): SavedPrRecord | null {
  try {
    const raw = localStorage.getItem(PR_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedPrRecord;
  } catch {
    return null;
  }
}

function savePersonalPr(record: SavedPrRecord): void {
  try {
    localStorage.setItem(PR_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export interface SectorBannerState {
  sectorName: string;
  deltaSec: number;
  timeSec: number;
  shownUntil: number;
}

export interface LandmarkToastState {
  landmark: CourseLandmark;
  shownUntil: number;
}

interface GameStoreState {
  course: CourseData | null;
  loadError: string | null;
  ghostOptions: GhostOption[];
  personalPr: SavedPrRecord | null;

  phase: GamePhase;
  countdownValue: number; // 3 -> 2 -> 1 -> 0(GO!)
  countdownTimer: number;

  // Rider setup
  riderWeightKg: number;
  bikeWeightKg: number;
  ftpWatts: number;
  selectedGhostId: GhostId;

  // Controls
  controlMode: ControlMode;
  simSpeed: number; // 1, 2, 5 (in free mode) or 1 in arcade
  cruiseWatts: number; // 100..320 in arcade, 0..800 in free
  isAttacking: boolean;
  staminaPct: number; // 0..100
  bonkRemainingSec: number; // >0 means overheated / bonked
  cameraMode: CameraMode;
  showRoadsideSnapshots: boolean;
  cameraOrbitYaw: number;
  cameraOrbitPitch: number;
  isOrbitDragging: boolean;
  isPaused: boolean;

  // Live ride telemetry
  distance: number;
  elapsedTime: number;
  speedMps: number;
  speedKmh: number;
  actualPower: number;
  displayedPower: number;
  cadenceRpm: number;
  heartRateBpm: number;
  currentGrade: number;
  altitude: number;
  isDancing: boolean;

  // Ghost comparison
  ghostDistance: number;
  ghostGapSec: number; // negative = player ahead of ghost

  // Run stats & PR recording
  powerSum: number;
  powerSamples: number;
  avgPower: number;
  maxPower: number;
  isNewPr: boolean;
  runTrace: GhostSample[];
  nextTraceTime: number;
  sectorSplits: SectorSplit[];
  completedSectorIds: string[];
  triggeredLandmarkIds: string[];
  sectorPowerAccum: number;
  sectorPowerCount: number;

  // Active HUD popups
  sectorBanner: SectorBannerState | null;
  landmarkToast: LandmarkToastState | null;

  // Actions
  loadCourse: () => Promise<void>;
  setRiderWeightKg: (kg: number) => void;
  setFtpWatts: (ftp: number) => void;
  setSelectedGhostId: (id: GhostId) => void;
  setControlMode: (mode: ControlMode) => void;
  setSimSpeed: (speed: number) => void;
  adjustCruiseWatts: (delta: number) => void;
  setCruiseWatts: (watts: number) => void;
  setAttacking: (active: boolean) => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleCameraMode: () => void;
  toggleRoadsideSnapshots: () => void;
  setOrbitDrag: (dragging: boolean) => void;
  addOrbitDelta: (dYaw: number, dPitch: number) => void;
  togglePause: () => void;
  jumpToDistance: (d: number, showLandmark?: CourseLandmark) => void;
  startRace: () => void;
  resetToLobby: () => void;
  retryWithPersonalPr: () => void;
  tick: (rawDt: number) => void;
}

const CAMERA_ORDER: CameraMode[] = ['chase', 'low', 'side', 'pov'];

export const useGameStore = create<GameStoreState>((set, get) => ({
  course: null,
  loadError: null,
  ghostOptions: [],
  personalPr: loadPersonalPr(),

  phase: 'lobby',
  countdownValue: 3,
  countdownTimer: 0,

  riderWeightKg: 70,
  bikeWeightKg: 8,
  ftpWatts: 240,
  selectedGhostId: 'intermediate',

  controlMode: 'arcade',
  simSpeed: 1,
  cruiseWatts: 220,
  isAttacking: false,
  staminaPct: 100,
  bonkRemainingSec: 0,
  cameraMode: 'chase',
  showRoadsideSnapshots: true,
  cameraOrbitYaw: 0,
  cameraOrbitPitch: 0,
  isOrbitDragging: false,
  isPaused: false,

  distance: 0,
  elapsedTime: 0,
  speedMps: 0,
  speedKmh: 0,
  actualPower: 0,
  displayedPower: 0,
  cadenceRpm: 0,
  heartRateBpm: 92,
  currentGrade: 6.5,
  altitude: 99.2,
  isDancing: false,

  ghostDistance: 0,
  ghostGapSec: 0,

  powerSum: 0,
  powerSamples: 0,
  avgPower: 0,
  maxPower: 0,
  isNewPr: false,
  runTrace: [],
  nextTraceTime: 0.5,
  sectorSplits: [],
  completedSectorIds: [],
  triggeredLandmarkIds: [],
  sectorPowerAccum: 0,
  sectorPowerCount: 0,

  sectorBanner: null,
  landmarkToast: null,

  loadCourse: async () => {
    try {
      const res = await fetch('/data/namsan-course.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const course = (await res.json()) as CourseData;
      const personalPr = get().personalPr;
      const ghostOptions = buildGhostOptions(course, personalPr);
      const startPose = sampleCourseAtDistance(course.points, 0);
      set({
        course,
        ghostOptions,
        loadError: null,
        altitude: startPose.alt,
        currentGrade: startPose.grade,
        selectedGhostId: personalPr ? 'personal-pr' : 'intermediate',
      });
    } catch (err) {
      set({ loadError: err instanceof Error ? err.message : '코스 데이터를 불러오지 못했습니다.' });
    }
  },

  setRiderWeightKg: (kg) => set({ riderWeightKg: Math.max(45, Math.min(110, kg)) }),
  setFtpWatts: (ftp) => set({ ftpWatts: Math.max(140, Math.min(420, ftp)) }),
  setSelectedGhostId: (id) => set({ selectedGhostId: id }),

  setControlMode: (mode) =>
    set((state) => ({
      controlMode: mode,
      simSpeed: mode === 'arcade' ? 1 : state.simSpeed,
      bonkRemainingSec: mode === 'free' ? 0 : state.bonkRemainingSec,
      cruiseWatts:
        mode === 'arcade'
          ? Math.max(100, Math.min(320, state.cruiseWatts))
          : state.cruiseWatts,
    })),

  setSimSpeed: (speed) => set({ simSpeed: speed }),

  adjustCruiseWatts: (delta) =>
    set((state) => {
      const minW = state.controlMode === 'arcade' ? 100 : 0;
      const maxW = state.controlMode === 'arcade' ? 320 : 800;
      return { cruiseWatts: Math.max(minW, Math.min(maxW, Math.round(state.cruiseWatts + delta))) };
    }),

  setCruiseWatts: (watts) =>
    set((state) => {
      const minW = state.controlMode === 'arcade' ? 100 : 0;
      const maxW = state.controlMode === 'arcade' ? 320 : 800;
      return { cruiseWatts: Math.max(minW, Math.min(maxW, Math.round(watts))) };
    }),

  setAttacking: (active) => set({ isAttacking: active }),

  setCameraMode: (mode) => set({ cameraMode: mode, cameraOrbitYaw: 0, cameraOrbitPitch: 0 }),

  cycleCameraMode: () =>
    set((state) => {
      const idx = CAMERA_ORDER.indexOf(state.cameraMode);
      const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
      return { cameraMode: next, cameraOrbitYaw: 0, cameraOrbitPitch: 0 };
    }),

  toggleRoadsideSnapshots: () =>
    set((state) => ({ showRoadsideSnapshots: !state.showRoadsideSnapshots })),

  setOrbitDrag: (dragging) => set({ isOrbitDragging: dragging }),

  addOrbitDelta: (dYaw, dPitch) =>
    set((state) => ({
      cameraOrbitYaw: Math.max(-2.4, Math.min(2.4, state.cameraOrbitYaw + dYaw)),
      cameraOrbitPitch: Math.max(-0.45, Math.min(0.65, state.cameraOrbitPitch + dPitch)),
    })),

  togglePause: () => set((state) => ({ isPaused: !state.isPaused })),

  jumpToDistance: (d, showLandmark) => {
    const { course, ghostOptions, selectedGhostId } = get();
    if (!course) return;
    const clampedD = Math.max(0, Math.min(course.meta.totalDistance - 15, d));
    const pose = sampleCourseAtDistance(course.points, clampedD);
    const activeGhost = ghostOptions.find((g) => g.id === selectedGhostId) ?? ghostOptions[0];
    const approxTime = activeGhost ? sampleGhostTimeAtDistance(activeGhost.trace, clampedD) : 0;
    const now = performance.now();

    const triggeredLandmarkIds = course.landmarks
      .filter((lm) => lm.d < clampedD - 25)
      .map((lm) => lm.id);
    if (showLandmark) triggeredLandmarkIds.push(showLandmark.id);

    const completedSectorIds = course.sectors
      .filter((s) => s.endDistance < clampedD)
      .map((s) => s.id);

    set({
      distance: clampedD,
      elapsedTime: approxTime,
      ghostDistance: clampedD,
      ghostGapSec: 0,
      altitude: pose.alt,
      currentGrade: pose.grade,
      speedMps: Math.max(2.6, get().speedMps),
      speedKmh: Math.max(9.4, get().speedKmh),
      triggeredLandmarkIds,
      completedSectorIds,
      landmarkToast: showLandmark ? { landmark: showLandmark, shownUntil: now + 4500 } : get().landmarkToast,
    });
  },

  startRace: () => {
    const { course, ftpWatts } = get();
    if (!course) return;
    const startPose = sampleCourseAtDistance(course.points, 0);
    set({
      phase: 'countdown',
      countdownValue: 3,
      countdownTimer: 0,
      isPaused: false,
      distance: 0,
      elapsedTime: 0,
      speedMps: 0,
      speedKmh: 0,
      cruiseWatts: Math.min(260, Math.max(180, Math.round(ftpWatts * 0.92))),
      isAttacking: false,
      staminaPct: 100,
      bonkRemainingSec: 0,
      actualPower: 0,
      displayedPower: 0,
      cadenceRpm: 0,
      heartRateBpm: 98,
      currentGrade: startPose.grade,
      altitude: startPose.alt,
      isDancing: false,
      ghostDistance: 0,
      ghostGapSec: 0,
      powerSum: 0,
      powerSamples: 0,
      avgPower: 0,
      maxPower: 0,
      isNewPr: false,
      runTrace: [{ t: 0, d: 0 }],
      nextTraceTime: 0.5,
      sectorSplits: [],
      completedSectorIds: [],
      triggeredLandmarkIds: [],
      sectorPowerAccum: 0,
      sectorPowerCount: 0,
      sectorBanner: null,
      landmarkToast: null,
      cameraOrbitYaw: 0,
      cameraOrbitPitch: 0,
    });
  },

  resetToLobby: () => {
    const { course } = get();
    const startPose = course ? sampleCourseAtDistance(course.points, 0) : null;
    set({
      phase: 'lobby',
      isPaused: false,
      isAttacking: false,
      distance: 0,
      elapsedTime: 0,
      speedMps: 0,
      speedKmh: 0,
      staminaPct: 100,
      bonkRemainingSec: 0,
      ghostDistance: 0,
      ghostGapSec: 0,
      altitude: startPose?.alt ?? 99.2,
      currentGrade: startPose?.grade ?? 6.5,
      sectorBanner: null,
      landmarkToast: null,
      cameraOrbitYaw: 0,
      cameraOrbitPitch: 0,
    });
  },

  retryWithPersonalPr: () => {
    const { personalPr } = get();
    if (personalPr) {
      set({ selectedGhostId: 'personal-pr', controlMode: 'arcade', simSpeed: 1 });
    }
    get().startRace();
  },

  tick: (rawDt) => {
    const state = get();
    const { course, phase, isPaused } = state;
    if (!course) return;

    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Smooth camera orbit spring-back when not dragging
    if (!state.isOrbitDragging && (Math.abs(state.cameraOrbitYaw) > 0.002 || Math.abs(state.cameraOrbitPitch) > 0.002)) {
      const decay = Math.exp(-3.5 * dt);
      set({
        cameraOrbitYaw: state.cameraOrbitYaw * decay,
        cameraOrbitPitch: state.cameraOrbitPitch * decay,
      });
    }

    if (isPaused) return;

    if (phase === 'countdown') {
      const nextTimer = state.countdownTimer + dt;
      // 3 (0..0.85s), 2 (0.85..1.7s), 1 (1.7..2.55s), GO! -> riding
      if (nextTimer >= 2.55) {
        const now = performance.now();
        const startLm = course.landmarks[0];
        set({
          phase: 'riding',
          countdownValue: 0,
          countdownTimer: 0,
          speedMps: 2.8,
          speedKmh: 10.1,
          triggeredLandmarkIds: startLm ? [startLm.id] : [],
          landmarkToast: startLm ? { landmark: startLm, shownUntil: now + 3800 } : null,
        });
      } else {
        const val = nextTimer < 0.85 ? 3 : nextTimer < 1.7 ? 2 : 1;
        set({ countdownTimer: nextTimer, countdownValue: val });
      }
      return;
    }

    if (phase !== 'riding') return;

    const simMul = state.controlMode === 'free' ? state.simSpeed : 1;
    const simDt = dt * simMul;
    const pose = sampleCourseAtDistance(course.points, state.distance);

    let staminaPct = state.staminaPct;
    let bonkRemainingSec = state.bonkRemainingSec;
    let targetPower = state.cruiseWatts;
    let attackingNow = false;

    if (state.controlMode === 'arcade') {
      if (bonkRemainingSec > 0) {
        bonkRemainingSec = Math.max(0, bonkRemainingSec - simDt);
        targetPower = 120;
        staminaPct = Math.min(30, staminaPct + 5.5 * simDt);
      } else {
        if (state.isAttacking && staminaPct > 0.5) {
          attackingNow = true;
          // Explosive standing climb attack: +185W boost!
          targetPower = Math.min(540, state.cruiseWatts + 185);
          // Drain ~14% per second -> ~7 seconds continuous full-gas attack
          staminaPct = Math.max(0, staminaPct - 14.5 * simDt);
        } else {
          // Cruise mode: drain slowly above FTP, recover below FTP
          const ratio = state.cruiseWatts / Math.max(150, state.ftpWatts);
          if (ratio > 1.02) {
            const excess = ratio - 1.0;
            staminaPct = Math.max(0, staminaPct - excess * 16.0 * simDt);
          } else {
            const recoveryFactor = Math.max(0.15, 1.05 - ratio);
            staminaPct = Math.min(100, staminaPct + recoveryFactor * 11.0 * simDt);
          }
        }

        if (staminaPct <= 0.1) {
          staminaPct = 0;
          bonkRemainingSec = 5.0;
          attackingNow = false;
          targetPower = 120;
        }
      }
    } else {
      // Free simulation mode: allow optional attack boost without bonk
      if (state.isAttacking) {
        attackingNow = true;
        targetPower = Math.min(800, state.cruiseWatts + 180);
      }
      staminaPct = 100;
      bonkRemainingSec = 0;
    }

    // Smooth actual power ramp (like real leg torque)
    const actualPower = state.actualPower + (targetPower - state.actualPower) * Math.min(1, dt * 8);
    const nextTime = state.elapsedTime + simDt;

    // Subtle realistic power meter jitter (±4W)
    const jitter =
      Math.sin(nextTime * 5.3) * 2.5 + Math.cos(nextTime * 11.7) * 1.8;
    const displayedPower = Math.max(0, Math.round(actualPower + jitter));

    const nextSpeedMps = stepCyclingPhysics({
      speedMps: state.speedMps,
      powerWatts: actualPower,
      gradePct: pose.grade,
      totalMassKg: state.riderWeightKg + state.bikeWeightKg,
      dt: simDt,
    });

    const nextDistance = Math.min(course.meta.totalDistance, state.distance + nextSpeedMps * simDt);
    const nextPose = sampleCourseAtDistance(course.points, nextDistance);

    // Dancing state: left-click attack OR steep wall >= 9.0% with high effort
    const isDancing =
      bonkRemainingSec <= 0 && (attackingNow || (nextPose.grade >= 9.0 && actualPower >= state.ftpWatts * 0.95));

    // Realistic cadence calculation
    let targetCadence = 84 - Math.max(0, nextPose.grade - 4) * 2.2 + (actualPower - 200) * 0.04;
    if (isDancing) targetCadence = Math.max(66, Math.min(82, targetCadence - 4));
    if (bonkRemainingSec > 0) targetCadence = 58;
    targetCadence = Math.max(52, Math.min(108, targetCadence));
    const cadenceRpm = state.cadenceRpm + (targetCadence - state.cadenceRpm) * Math.min(1, dt * 4);

    // Virtual heart rate response
    const effortRatio = actualPower / Math.max(150, state.ftpWatts);
    const targetHr = Math.min(
      194,
      Math.max(108, 112 + effortRatio * 56 + (100 - staminaPct) * 0.22 + (attackingNow ? 8 : 0))
    );
    const heartRateBpm = state.heartRateBpm + (targetHr - state.heartRateBpm) * Math.min(1, simDt * 0.35);

    // Ghost comparison
    const activeGhost =
      state.ghostOptions.find((g) => g.id === state.selectedGhostId) ?? state.ghostOptions[0];
    const ghostDistance = activeGhost
      ? sampleGhostDistanceAtTime(activeGhost.trace, nextTime)
      : 0;
    const ghostTimeAtPlayerDist = activeGhost
      ? sampleGhostTimeAtDistance(activeGhost.trace, nextDistance)
      : nextTime;
    // Negative = player is ahead of ghost (faster)
    const ghostGapSec = nextTime - ghostTimeAtPlayerDist;

    // Accumulate run stats
    const powerSum = state.powerSum + actualPower * simDt;
    const powerSamples = state.powerSamples + simDt;
    const avgPower = powerSamples > 0 ? Math.round(powerSum / powerSamples) : 0;
    const maxPower = Math.max(state.maxPower, Math.round(actualPower));
    const sectorPowerAccum = state.sectorPowerAccum + actualPower * simDt;
    const sectorPowerCount = state.sectorPowerCount + simDt;

    // Record 0.5s ghost trace
    let runTrace = state.runTrace;
    let nextTraceTime = state.nextTraceTime;
    if (nextTime >= nextTraceTime) {
      runTrace = [...runTrace, { t: Number(nextTime.toFixed(2)), d: Number(nextDistance.toFixed(1)) }];
      nextTraceTime = nextTime + 0.5;
    }

    const now = performance.now();
    let sectorBanner = state.sectorBanner && state.sectorBanner.shownUntil > now ? state.sectorBanner : null;
    let landmarkToast = state.landmarkToast && state.landmarkToast.shownUntil > now ? state.landmarkToast : null;
    let completedSectorIds = state.completedSectorIds;
    let sectorSplits = state.sectorSplits;
    let nextSectorPowerAccum = sectorPowerAccum;
    let nextSectorPowerCount = sectorPowerCount;

    // Check sector completion
    for (const sector of course.sectors) {
      if (nextDistance >= sector.endDistance && !completedSectorIds.includes(sector.id)) {
        const ghostSectorTime = activeGhost
          ? sampleGhostTimeAtDistance(activeGhost.trace, sector.endDistance)
          : nextTime;
        const deltaSec = nextTime - ghostSectorTime;
        const secAvgPwr =
          nextSectorPowerCount > 0 ? Math.round(nextSectorPowerAccum / nextSectorPowerCount) : avgPower;

        completedSectorIds = [...completedSectorIds, sector.id];
        sectorSplits = [
          ...sectorSplits,
          {
            sectorId: sector.id,
            sectorName: sector.name,
            playerTimeSec: nextTime,
            ghostTimeSec: ghostSectorTime,
            deltaSec,
            avgPower: secAvgPwr,
          },
        ];
        sectorBanner = {
          sectorName: sector.name,
          deltaSec,
          timeSec: nextTime,
          shownUntil: now + 3800,
        };
        nextSectorPowerAccum = 0;
        nextSectorPowerCount = 0;
      }
    }

    // Check landmark snapshot triggers (trigger within ±20m as player passes)
    let triggeredLandmarkIds = state.triggeredLandmarkIds;
    for (const lm of course.landmarks) {
      if (nextDistance >= lm.d - 18 && !triggeredLandmarkIds.includes(lm.id)) {
        triggeredLandmarkIds = [...triggeredLandmarkIds, lm.id];
        landmarkToast = {
          landmark: lm,
          shownUntil: now + 4400,
        };
      }
    }

    // Check finish!
    if (nextDistance >= course.meta.totalDistance - 0.5) {
      const finalTrace = [
        ...runTrace,
        { t: Number(nextTime.toFixed(2)), d: course.meta.totalDistance },
      ];
      const wKg = Number((avgPower / state.riderWeightKg).toFixed(2));
      const prevPr = state.personalPr;
      const isNewPr =
        state.controlMode === 'arcade' && (!prevPr || nextTime < prevPr.finishTimeSec);

      let nextPersonalPr = prevPr;
      let nextGhostOptions = state.ghostOptions;
      if (isNewPr) {
        nextPersonalPr = {
          finishTimeSec: nextTime,
          avgPower,
          maxPower,
          wKg,
          recordedAt: new Date().toISOString(),
          trace: finalTrace,
        };
        savePersonalPr(nextPersonalPr);
        nextGhostOptions = buildGhostOptions(course, nextPersonalPr);
      }

      set({
        phase: 'finished',
        distance: course.meta.totalDistance,
        elapsedTime: nextTime,
        speedMps: nextSpeedMps,
        speedKmh: nextSpeedMps * 3.6,
        actualPower,
        displayedPower,
        cadenceRpm,
        heartRateBpm,
        currentGrade: nextPose.grade,
        altitude: nextPose.alt,
        isDancing: false,
        isAttacking: false,
        staminaPct,
        bonkRemainingSec: 0,
        ghostDistance,
        ghostGapSec,
        powerSum,
        powerSamples,
        avgPower,
        maxPower,
        isNewPr,
        personalPr: nextPersonalPr,
        ghostOptions: nextGhostOptions,
        runTrace: finalTrace,
        sectorSplits,
        completedSectorIds,
        triggeredLandmarkIds,
        sectorBanner: null,
        landmarkToast: null,
      });
      return;
    }

    set({
      distance: nextDistance,
      elapsedTime: nextTime,
      speedMps: nextSpeedMps,
      speedKmh: nextSpeedMps * 3.6,
      actualPower,
      displayedPower,
      cadenceRpm,
      heartRateBpm,
      currentGrade: nextPose.grade,
      altitude: nextPose.alt,
      isDancing,
      staminaPct,
      bonkRemainingSec,
      ghostDistance,
      ghostGapSec,
      powerSum,
      powerSamples,
      avgPower,
      maxPower,
      runTrace,
      nextTraceTime,
      sectorSplits,
      completedSectorIds,
      triggeredLandmarkIds,
      sectorPowerAccum: nextSectorPowerAccum,
      sectorPowerCount: nextSectorPowerCount,
      sectorBanner,
      landmarkToast,
    });
  },
}));
