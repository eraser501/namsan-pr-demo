import type {
  CourseData,
  CoursePoint,
  GhostOption,
  GhostSample,
  SampledCoursePose,
  SavedPrRecord,
} from '../types/course';

const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;
const CRR = 0.0042;
const CDA = 0.32;
const DRIVETRAIN_EFF = 0.97;

export function isDistanceInZones(d: number, zones: [number, number][]): boolean {
  for (let i = 0; i < zones.length; i++) {
    if (d >= zones[i][0] && d <= zones[i][1]) return true;
  }
  return false;
}

/**
 * Sample smoothed position, grade, tangent, right-vector, yaw, and pitch at distance `d` (meters).
 */
export function sampleCourseAtDistance(points: CoursePoint[], rawD: number): SampledCoursePose {
  const last = points[points.length - 1];
  const d = Math.max(0, Math.min(last.d, rawD));

  let lo = 0;
  let hi = points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].d <= d) lo = mid;
    else hi = mid;
  }

  const a = points[lo];
  const b = points[hi];
  const span = Math.max(0.0001, b.d - a.d);
  const t = Math.max(0, Math.min(1, (d - a.d) / span));

  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const z = a.z + (b.z - a.z) * t;
  const alt = a.alt + (b.alt - a.alt) * t;
  const grade = a.grade + (b.grade - a.grade) * t;

  // Smooth tangent using wider window (prev -> next) to avoid kinks on corners
  const prevIdx = Math.max(0, lo - 1);
  const nextIdx = Math.min(points.length - 1, hi + 1);
  const pa = points[prevIdx];
  const pb = points[nextIdx];
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dz = pb.z - pa.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const tz = dz / len;

  // Horizontal right vector (tangent x up)
  const hLen = Math.hypot(tx, tz) || 1;
  const htx = tx / hLen;
  const htz = tz / hLen;
  // In Three.js (+Y up), cross((htx, 0, htz), (0, 1, 0)) = (-htz, 0, htx)
  const rx = -htz;
  const rz = htx;

  const yaw = Math.atan2(htx, htz);
  const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, ty)));

  return { d, x, y, z, alt, grade, tx, ty, tz, rx, rz, yaw, pitch };
}

/**
 * Compute next velocity (m/s) via realistic cycling climb force balance.
 */
export function stepCyclingPhysics(params: {
  speedMps: number;
  powerWatts: number;
  gradePct: number;
  totalMassKg: number;
  dt: number;
}): number {
  const { speedMps, powerWatts, gradePct, totalMassKg, dt } = params;
  const v = Math.max(0.8, speedMps);
  const slopeRad = Math.atan(gradePct / 100);

  const fGravity = totalMassKg * GRAVITY * Math.sin(slopeRad);
  const fRolling = totalMassKg * GRAVITY * CRR * Math.cos(slopeRad);
  const fAero = 0.5 * AIR_DENSITY * CDA * v * v;
  const fResist = fGravity + fRolling + fAero;

  // Cap low-speed torque so standing starts feel smooth rather than infinite acceleration
  const effectiveV = Math.max(1.8, v);
  const fDrive = (Math.max(0, powerWatts) * DRIVETRAIN_EFF) / effectiveV;

  // Slight inertial damping factor (1.35) accounts for wheel rotational inertia & responsive feel
  const accel = (fDrive - fResist) / (totalMassKg * 1.35);
  const nextV = speedMps + accel * dt;

  // Clamp sensible climbing speeds (min ~2.2 km/h if pedaling, max ~60 km/h)
  const minV = powerWatts > 20 ? 0.8 : 0;
  return Math.max(minV, Math.min(16.5, nextV));
}

/**
 * Simulate a realistic constant-power ghost trace over the actual course grade profile,
 * calibrated via binary search to finish in `targetTimeSec`.
 */
export function generateCalibratedGhostTrace(
  points: CoursePoint[],
  targetTimeSec: number,
  massKg = 78
): { trace: GhostSample[]; avgPower: number } {
  const totalDist = points[points.length - 1].d;

  const simulateWithPower = (watts: number): { finishTime: number; trace: GhostSample[] } => {
    let d = 0;
    let v = 3.2;
    let t = 0;
    const dt = 0.5;
    const trace: GhostSample[] = [{ t: 0, d: 0 }];
    let nextRecord = 2;

    while (d < totalDist && t < 1800) {
      const pose = sampleCourseAtDistance(points, d);
      // Slight realistic push on steep climbs (+6%) and sprint in final 180m (+12%)
      let p = watts;
      if (pose.grade > 8.5) p *= 1.07;
      if (d > totalDist - 180) p *= 1.12;
      v = stepCyclingPhysics({ speedMps: v, powerWatts: p, gradePct: pose.grade, totalMassKg: massKg, dt });
      d += v * dt;
      t += dt;
      if (t >= nextRecord) {
        trace.push({ t: Number(t.toFixed(1)), d: Number(Math.min(totalDist, d).toFixed(1)) });
        nextRecord += 2;
      }
    }
    trace.push({ t: Number(t.toFixed(1)), d: totalDist });
    return { finishTime: t, trace };
  };

  let lo = 110;
  let hi = 560;
  let best = simulateWithPower(250);
  let bestWatts = 250;

  for (let iter = 0; iter < 12; iter++) {
    const mid = (lo + hi) / 2;
    const res = simulateWithPower(mid);
    best = res;
    bestWatts = mid;
    if (res.finishTime > targetTimeSec) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { trace: best.trace, avgPower: Math.round(bestWatts) };
}

export function buildGhostOptions(course: CourseData, personalPr: SavedPrRecord | null): GhostOption[] {
  const beginner = generateCalibratedGhostTrace(course.points, 600); // 10:00
  const intermediate = generateCalibratedGhostTrace(course.points, 450); // 07:30
  const pro = generateCalibratedGhostTrace(course.points, 350); // 05:50

  const options: GhostOption[] = [];

  if (personalPr) {
    options.push({
      id: 'personal-pr',
      label: '내 최고 기록 (PR)',
      badge: 'MY PR',
      targetTimeSec: Math.round(personalPr.finishTimeSec),
      avgPowerHint: personalPr.avgPower,
      color: '#f472b6',
      trace: personalPr.trace,
    });
  }

  options.push(
    {
      id: 'fit-actual',
      label: '실제 FIT 주행 고스트',
      badge: 'REAL FIT',
      targetTimeSec: course.meta.fitRideTimeSec,
      avgPowerHint: course.meta.fitAvgPower,
      color: '#38bdf8',
      trace: course.fitGhost,
    },
    {
      id: 'beginner',
      label: '입문 페이서',
      badge: '10분 컷',
      targetTimeSec: 600,
      avgPowerHint: beginner.avgPower,
      color: '#4ade80',
      trace: beginner.trace,
    },
    {
      id: 'intermediate',
      label: '중급 PR 페이서',
      badge: '7분 30초',
      targetTimeSec: 450,
      avgPowerHint: intermediate.avgPower,
      color: '#22d3ee',
      trace: intermediate.trace,
    },
    {
      id: 'pro',
      label: '고수 업힐러 (KOM)',
      badge: '5분 50초',
      targetTimeSec: 350,
      avgPowerHint: pro.avgPower,
      color: '#fb923c',
      trace: pro.trace,
    }
  );

  return options;
}

export function sampleGhostDistanceAtTime(trace: GhostSample[], elapsedSec: number): number {
  if (!trace.length) return 0;
  if (elapsedSec <= 0) return 0;
  const last = trace[trace.length - 1];
  if (elapsedSec >= last.t) return last.d;

  let lo = 0;
  let hi = trace.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (trace[mid].t <= elapsedSec) lo = mid;
    else hi = mid;
  }
  const a = trace[lo];
  const b = trace[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const f = (elapsedSec - a.t) / span;
  return a.d + (b.d - a.d) * f;
}

export function sampleGhostTimeAtDistance(trace: GhostSample[], distanceMeters: number): number {
  if (!trace.length) return 0;
  if (distanceMeters <= 0) return 0;
  const last = trace[trace.length - 1];
  if (distanceMeters >= last.d) return last.t;

  let lo = 0;
  let hi = trace.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (trace[mid].d <= distanceMeters) lo = mid;
    else hi = mid;
  }
  const a = trace[lo];
  const b = trace[hi];
  const span = Math.max(0.0001, b.d - a.d);
  const f = (distanceMeters - a.d) / span;
  return a.t + (b.t - a.t) * f;
}

export function formatTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatClockMinSec(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
