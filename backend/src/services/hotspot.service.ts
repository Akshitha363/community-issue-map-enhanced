import { Issue } from '../models/Issue';

export interface SpatialPoint {
  id: string;
  issueCode: string;
  title: string;
  category: string;
  urgency: string;
  status: string;
  areaLabel: string;
  duplicateCount: number;
  lat: number;
  lng: number;
}

export interface HotspotCluster {
  clusterId: number;
  centroid: { lat: number; lng: number };
  radiusMeters: number;
  issueCount: number;
  weightedReportCount: number;
  unresolvedCount: number;
  highUrgencyCount: number;
  dominantCategory: string;
  areaLabel: string;
  severity: 'Emerging' | 'Elevated' | 'High';
  categoryBreakdown: Record<string, number>;
  issues: { id: string; issueCode: string; title: string; status: string; urgency: string; category: string }[];
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a = sinLat * sinLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Pure, explainable DBSCAN density-based spatial clustering over generalized public coordinates.
 * Never consumes or exposes private report coordinates.
 */
export function runDbscan(
  points: SpatialPoint[],
  epsMeters = 550,
  minPoints = 2
): { clusters: HotspotCluster[]; noiseCount: number } {
  const n = points.length;
  const visited = new Array<boolean>(n).fill(false);
  const clusterIds = new Array<number>(n).fill(-1); // -1 = unclustered/noise

  const regionQuery = (idx: number): number[] => {
    const p = points[idx];
    const neighbors: number[] = [];
    for (let j = 0; j < n; j++) {
      if (haversineMeters(p.lat, p.lng, points[j].lat, points[j].lng) <= epsMeters) {
        neighbors.push(j);
      }
    }
    return neighbors;
  };

  let currentCluster = 0;

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const neighbors = regionQuery(i);
    if (neighbors.length < minPoints) {
      continue; // noise point
    }

    currentCluster++;
    clusterIds[i] = currentCluster;

    const seedQueue = [...neighbors];
    const inQueue = new Set<number>(neighbors);

    for (let q = 0; q < seedQueue.length; q++) {
      const idx = seedQueue[q];
      if (!visited[idx]) {
        visited[idx] = true;
        const idxNeighbors = regionQuery(idx);
        if (idxNeighbors.length >= minPoints) {
          for (const nb of idxNeighbors) {
            if (!inQueue.has(nb)) {
              inQueue.add(nb);
              seedQueue.push(nb);
            }
          }
        }
      }
      if (clusterIds[idx] === -1) {
        clusterIds[idx] = currentCluster;
      }
    }
  }

  const grouped = new Map<number, SpatialPoint[]>();
  let noiseCount = 0;

  for (let i = 0; i < n; i++) {
    const cid = clusterIds[i];
    if (cid === -1) {
      noiseCount++;
      continue;
    }
    const list = grouped.get(cid) || [];
    list.push(points[i]);
    grouped.set(cid, list);
  }

  const clusters: HotspotCluster[] = [];
  for (const [clusterId, members] of grouped.entries()) {
    const avgLat = members.reduce((s, m) => s + m.lat, 0) / members.length;
    const avgLng = members.reduce((s, m) => s + m.lng, 0) / members.length;
    const maxDist = members.reduce(
      (mx, m) => Math.max(mx, haversineMeters(avgLat, avgLng, m.lat, m.lng)),
      0
    );

    const categoryBreakdown: Record<string, number> = {};
    const areaCounts: Record<string, number> = {};
    let unresolvedCount = 0;
    let highUrgencyCount = 0;
    let weightedReportCount = 0;

    for (const m of members) {
      categoryBreakdown[m.category] = (categoryBreakdown[m.category] || 0) + 1;
      const areaKey = m.areaLabel.includes(',')
        ? m.areaLabel.split(',').slice(-1)[0].trim()
        : m.areaLabel.trim();
      areaCounts[areaKey] = (areaCounts[areaKey] || 0) + 1;
      if (m.status !== 'Resolved') unresolvedCount++;
      if (m.urgency === 'High' || m.urgency === 'Critical') highUrgencyCount++;
      weightedReportCount += 1 + (m.duplicateCount || 0);
    }

    const dominantCategory =
      Object.entries(categoryBreakdown).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Other';
    const areaLabel =
      Object.entries(areaCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'District Zone';

    const severity: HotspotCluster['severity'] =
      highUrgencyCount >= 2 || weightedReportCount >= 5
        ? 'High'
        : unresolvedCount >= 2 || weightedReportCount >= 3
          ? 'Elevated'
          : 'Emerging';

    clusters.push({
      clusterId,
      centroid: {
        lat: Number(avgLat.toFixed(5)),
        lng: Number(avgLng.toFixed(5))
      },
      radiusMeters: Math.max(250, Math.round(maxDist + 180)),
      issueCount: members.length,
      weightedReportCount,
      unresolvedCount,
      highUrgencyCount,
      dominantCategory,
      areaLabel,
      severity,
      categoryBreakdown,
      issues: members.map((m) => ({
        id: m.id,
        issueCode: m.issueCode,
        title: m.title,
        status: m.status,
        urgency: m.urgency,
        category: m.category
      }))
    });
  }

  clusters.sort((a, b) => b.weightedReportCount - a.weightedReportCount);
  return { clusters, noiseCount };
}

export async function detectSpatialHotspots(options?: {
  epsMeters?: number;
  minPoints?: number;
  status?: string;
  category?: string;
}) {
  const epsMeters = Math.min(2500, Math.max(150, Number(options?.epsMeters) || 550));
  const minPoints = Math.min(10, Math.max(2, Number(options?.minPoints) || 2));

  const filter: Record<string, unknown> = {};
  if (options?.status) filter.status = options.status;
  if (options?.category) filter.category = options.category;

  const docs = await Issue.find(filter)
    .select('issueCode title category urgency status areaLabel location duplicateCount')
    .limit(500);

  const points: SpatialPoint[] = docs
    .filter((d) => Array.isArray(d.location?.coordinates) && d.location.coordinates.length === 2)
    .map((d) => ({
      id: String(d._id),
      issueCode: d.issueCode,
      title: d.title,
      category: d.category,
      urgency: d.urgency,
      status: d.status,
      areaLabel: d.areaLabel,
      duplicateCount: d.duplicateCount || 0,
      lng: d.location.coordinates[0],
      lat: d.location.coordinates[1]
    }));

  const { clusters, noiseCount } = runDbscan(points, epsMeters, minPoints);

  return {
    algorithm: 'DBSCAN (Haversine distance over generalized public coordinates)',
    parameters: { epsMeters, minPoints },
    totalAnalyzedIssues: points.length,
    clusterCount: clusters.length,
    noiseCount,
    hotspots: clusters
  };
}
