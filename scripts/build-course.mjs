import fs from 'fs';
import path from 'path';
import FitParser from 'fit-file-parser';

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'raw_data', 'course-config.json');
const OUT_JSON = path.join(ROOT, 'public', 'data', 'namsan-course.json');
const OUT_SNAPSHOTS_DIR = path.join(ROOT, 'public', 'snapshots');

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function projectToLocal(lat, lon, alt, origin) {
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const metersPerDegLat = 111132.954;
  const metersPerDegLon = 111319.488 * cosLat;
  const x = (lon - origin.lon) * metersPerDegLon; // +East
  const z = -(lat - origin.lat) * metersPerDegLat; // -North, +South (Three.js right-handed)
  const y = alt - origin.alt;
  return { x, y, z };
}

function smoothArray(values, windowSize) {
  const half = Math.floor(windowSize / 2);
  return values.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(values.length - 1, i + half); j++) {
      sum += values[j];
      count++;
    }
    return sum / count;
  });
}

function copySnapshots(config) {
  fs.mkdirSync(OUT_SNAPSHOTS_DIR, { recursive: true });
  for (const lm of config.landmarks) {
    const src = path.join(ROOT, 'raw_data', 'snapshots', lm.sourceFile);
    const dst = path.join(OUT_SNAPSHOTS_DIR, lm.publicFile);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    } else {
      console.warn(`[WARN] Snapshot missing: ${src}`);
    }
  }
}

function parseFitFile(fitPath) {
  return new Promise((resolve, reject) => {
    const content = fs.readFileSync(fitPath);
    const parser = new FitParser({
      force: true,
      speedUnit: 'km/h',
      lengthUnit: 'm',
      elapsedRecordField: true,
    });
    parser.parse(content, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

async function main() {
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const fitPath = path.join(ROOT, config.fitFile);

  copySnapshots(config);

  const fitData = await parseFitFile(fitPath);
  const validRecords = (fitData.records || []).filter(
    (r) => typeof r.position_lat === 'number' && typeof r.position_long === 'number'
  );

  // Locate closest start record, then closest end record occurring after start
  let startIdx = 0;
  let bestStartDist = Infinity;
  for (let i = 0; i < validRecords.length; i++) {
    const r = validRecords[i];
    const d = haversineMeters(r.position_lat, r.position_long, config.crop.startLat, config.crop.startLon);
    // Prefer climbing direction (heading west/south into Namsan, alt rising)
    if (d < bestStartDist) {
      bestStartDist = d;
      startIdx = i;
    }
  }

  let endIdx = startIdx + 10;
  let bestEndDist = Infinity;
  for (let i = startIdx + 50; i < Math.min(validRecords.length, startIdx + 1200); i++) {
    const r = validRecords[i];
    const d = haversineMeters(r.position_lat, r.position_long, config.crop.endLat, config.crop.endLon);
    if (d < bestEndDist) {
      bestEndDist = d;
      endIdx = i;
    }
  }

  console.log(
    `Cropped FIT records: [${startIdx}..${endIdx}] (${endIdx - startIdx + 1} pts), startErr=${bestStartDist.toFixed(1)}m, endErr=${bestEndDist.toFixed(1)}m`
  );

  const slice = validRecords.slice(startIdx, endIdx + 1);
  const origin = {
    lat: slice[0].position_lat,
    lon: slice[0].position_long,
    alt: slice[0].enhanced_altitude ?? slice[0].altitude ?? 98,
  };

  // Build cumulative horizontal-ish distance and smoothed local coordinates
  const rawAlts = slice.map((r) => r.enhanced_altitude ?? r.altitude ?? origin.alt);
  const smoothAlts = smoothArray(smoothArray(rawAlts, config.altitudeSmoothingWindow), 5);

  const rawPoints = [];
  let cumDist = 0;
  const t0 = slice[0].elapsed_time ?? 0;

  for (let i = 0; i < slice.length; i++) {
    const r = slice[i];
    const pos = projectToLocal(r.position_lat, r.position_long, smoothAlts[i], origin);
    if (i > 0) {
      const prev = rawPoints[i - 1];
      const seg = Math.hypot(pos.x - prev.x, pos.z - prev.z);
      cumDist += seg;
    }
    rawPoints.push({
      d: cumDist,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      alt: smoothAlts[i],
      t: (r.elapsed_time ?? t0) - t0,
      power: typeof r.power === 'number' ? r.power : null,
    });
  }

  // Resample every N meters for smooth 3D spline and clean grade profile
  const step = config.resampleStepMeters || 10;
  const totalDistance = rawPoints[rawPoints.length - 1].d;
  const resampled = [];

  for (let targetD = 0; targetD <= totalDistance; targetD += step) {
    let idx = 0;
    while (idx < rawPoints.length - 2 && rawPoints[idx + 1].d < targetD) {
      idx++;
    }
    const a = rawPoints[idx];
    const b = rawPoints[idx + 1] || a;
    const span = b.d - a.d;
    const frac = span > 0.001 ? Math.max(0, Math.min(1, (targetD - a.d) / span)) : 0;
    resampled.push({
      d: Number(targetD.toFixed(1)),
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
      z: a.z + (b.z - a.z) * frac,
      alt: a.alt + (b.alt - a.alt) * frac,
    });
  }

  // Ensure exact finish point
  const lastRaw = rawPoints[rawPoints.length - 1];
  if (totalDistance - resampled[resampled.length - 1].d > 2) {
    resampled.push({
      d: Number(totalDistance.toFixed(1)),
      x: lastRaw.x,
      y: lastRaw.y,
      z: lastRaw.z,
      alt: lastRaw.alt,
    });
  }

  // Extra gentle smoothing on x, y, z so road curves are silky smooth
  const xs = smoothArray(resampled.map((p) => p.x), 3);
  const ys = smoothArray(resampled.map((p) => p.y), 5);
  const zs = smoothArray(resampled.map((p) => p.z), 3);
  // Keep endpoints anchored
  xs[0] = resampled[0].x;
  ys[0] = resampled[0].y;
  zs[0] = resampled[0].z;
  xs[xs.length - 1] = resampled[resampled.length - 1].x;
  ys[ys.length - 1] = resampled[resampled.length - 1].y;
  zs[zs.length - 1] = resampled[resampled.length - 1].z;

  const points = resampled.map((p, i) => {
    const prevIdx = Math.max(0, i - 1);
    const nextIdx = Math.min(resampled.length - 1, i + 1);
    const dd = resampled[nextIdx].d - resampled[prevIdx].d;
    const dy = ys[nextIdx] - ys[prevIdx];
    const rawGrade = dd > 0.1 ? (dy / dd) * 100 : 0;
    const grade = Math.max(-2, Math.min(14, rawGrade));
    return {
      d: p.d,
      x: Number(xs[i].toFixed(2)),
      y: Number(ys[i].toFixed(2)),
      z: Number(zs[i].toFixed(2)),
      alt: Number((origin.alt + ys[i]).toFixed(1)),
      grade: Number(grade.toFixed(2)),
    };
  });

  // Smooth grade slightly so HUD grade display feels natural
  const smoothGrades = smoothArray(points.map((p) => p.grade), 3);
  points.forEach((p, i) => {
    p.grade = Number(smoothGrades[i].toFixed(1));
  });

  // Build anonymized actual FIT ride ghost trace (every 2 seconds)
  const fitGhostSamples = [];
  let nextT = 0;
  for (const r of rawPoints) {
    if (r.t >= nextT) {
      fitGhostSamples.push({ t: Number(r.t.toFixed(1)), d: Number(r.d.toFixed(1)) });
      nextT += 2;
    }
  }
  const fitTotalTime = rawPoints[rawPoints.length - 1].t;
  if (fitGhostSamples[fitGhostSamples.length - 1]?.d < totalDistance) {
    fitGhostSamples.push({ t: Number(fitTotalTime.toFixed(1)), d: Number(totalDistance.toFixed(1)) });
  }
  const validPwrs = rawPoints.map((r) => r.power).filter((p) => typeof p === 'number' && p > 0);
  const fitAvgPower = validPwrs.length
    ? Math.round(validPwrs.reduce((a, b) => a + b, 0) / validPwrs.length)
    : 205;

  // Project Namsan Seoul Tower into the EXACT same local 3D coordinate system
  const towerLocal = projectToLocal(
    config.towerGps.lat,
    config.towerGps.lon,
    config.towerGps.baseAltitude,
    origin
  );

  // Map landmarks to closest point on course
  const landmarks = config.landmarks.map((lm) => {
    const clampedD = Math.min(totalDistance - 5, Math.max(5, lm.distance));
    let closest = points[0];
    let minDiff = Infinity;
    for (const p of points) {
      const diff = Math.abs(p.d - clampedD);
      if (diff < minDiff) {
        minDiff = diff;
        closest = p;
      }
    }
    return {
      id: lm.id,
      order: lm.order,
      title: lm.title,
      subtitle: lm.subtitle,
      tag: lm.tag,
      d: closest.d,
      x: closest.x,
      y: closest.y,
      z: closest.z,
      grade: closest.grade,
      side: lm.side,
      imageUrl: `/snapshots/${lm.publicFile}`,
    };
  });

  // Clamp last sector endDistance to totalDistance
  const sectors = config.sectors.map((s, idx) => ({
    ...s,
    endDistance: idx === config.sectors.length - 1 ? Number(totalDistance.toFixed(1)) : s.endDistance,
  }));

  const elevationGain = Number((points[points.length - 1].y - points[0].y).toFixed(1));
  const avgGrade = Number(((elevationGain / totalDistance) * 100).toFixed(1));
  const maxGrade = Number(Math.max(...points.map((p) => p.grade)).toFixed(1));

  const output = {
    meta: {
      courseId: config.courseId,
      title: config.title,
      subtitle: config.subtitle,
      totalDistance: Number(totalDistance.toFixed(1)),
      elevationGain,
      startAltitude: Number(origin.alt.toFixed(1)),
      summitAltitude: Number((origin.alt + elevationGain).toFixed(1)),
      avgGrade,
      maxGrade,
      fitRideTimeSec: Math.round(fitTotalTime),
      fitAvgPower,
    },
    tower: {
      x: Number(towerLocal.x.toFixed(2)),
      y: Number(towerLocal.y.toFixed(2)),
      z: Number(towerLocal.z.toFixed(2)),
      height: config.towerGps.height,
    },
    environmentZones: config.environmentZones,
    sectors,
    landmarks,
    fitGhost: fitGhostSamples,
    points,
  };

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(output, null, 2));

  console.log(`Generated ${OUT_JSON}`);
  console.log(
    `Course summary: ${output.meta.totalDistance}m, +${output.meta.elevationGain}m, avg ${output.meta.avgGrade}%, max ${output.meta.maxGrade}%, FIT time ${output.meta.fitRideTimeSec}s (${output.meta.fitAvgPower}W)`
  );
  console.log(`Namsan Tower local coords: (${output.tower.x}, ${output.tower.y}, ${output.tower.z})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
