export interface CoursePoint {
  d: number;
  x: number;
  y: number;
  z: number;
  alt: number;
  grade: number;
}

export interface CourseSector {
  id: string;
  name: string;
  startDistance: number;
  endDistance: number;
  accent: string;
}

export interface CourseLandmark {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  tag: string;
  d: number;
  x: number;
  y: number;
  z: number;
  grade: number;
  side: 'left' | 'right';
  imageUrl: string;
}

export interface GhostSample {
  t: number;
  d: number;
}

export interface CourseEnvironmentZones {
  stoneWallLeft: [number, number][];
  overlookVistaLeft: [number, number][];
  woodenDeckRight: [number, number][];
  cherryBlossomClusters: [number, number][];
  forsythiaZones: [number, number][];
}

export interface CourseData {
  meta: {
    courseId: string;
    title: string;
    subtitle: string;
    totalDistance: number;
    elevationGain: number;
    startAltitude: number;
    summitAltitude: number;
    avgGrade: number;
    maxGrade: number;
    fitRideTimeSec: number;
    fitAvgPower: number;
  };
  tower: {
    x: number;
    y: number;
    z: number;
    height: number;
  };
  environmentZones: CourseEnvironmentZones;
  sectors: CourseSector[];
  landmarks: CourseLandmark[];
  fitGhost: GhostSample[];
  points: CoursePoint[];
}

export type GamePhase = 'lobby' | 'countdown' | 'riding' | 'finished';
export type ControlMode = 'arcade' | 'free';
export type CameraMode = 'chase' | 'low' | 'side' | 'pov';
export type GhostId = 'beginner' | 'fit-actual' | 'intermediate' | 'pro' | 'personal-pr';

export interface GhostOption {
  id: GhostId;
  label: string;
  badge: string;
  targetTimeSec: number;
  avgPowerHint: number;
  color: string;
  trace: GhostSample[];
}

export interface SectorSplit {
  sectorId: string;
  sectorName: string;
  playerTimeSec: number;
  ghostTimeSec: number;
  deltaSec: number;
  avgPower: number;
}

export interface SavedPrRecord {
  finishTimeSec: number;
  avgPower: number;
  maxPower: number;
  wKg: number;
  recordedAt: string;
  trace: GhostSample[];
}

export interface SampledCoursePose {
  d: number;
  x: number;
  y: number;
  z: number;
  alt: number;
  grade: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  yaw: number;
  pitch: number;
}
