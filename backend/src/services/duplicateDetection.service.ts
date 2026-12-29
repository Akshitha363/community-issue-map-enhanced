import { Issue } from '../models/Issue';
import { Report } from '../models/Report';
import { ApiError } from '../utils/ApiError';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'near', 'been', 'have',
  'are', 'was', 'were', 'has', 'had', 'into', 'over', 'just', 'after', 'before',
  'about', 'very', 'more', 'some', 'such', 'there', 'their', 'they', 'them', 'our'
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Haversine distance in meters between two [lng, lat] coordinates.
 */
function distanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface DuplicateSuggestion {
  issueId: string;
  issueCode: string;
  title: string;
  category: string;
  status: string;
  areaLabel: string;
  distanceMeters: number;
  similarityScore: number;
  confidence: 'High' | 'Medium' | 'Low';
  reasons: string[];
}

/**
 * Suggests potential duplicate approved issues for a given report.
 * Only SUGGESTS candidates — a moderator must explicitly confirm any duplicate link.
 */
export async function findPotentialDuplicates(reportId: string): Promise<DuplicateSuggestion[]> {
  const report = await Report.findById(reportId);
  if (!report) {
    throw ApiError.notFound('Report not found');
  }

  // Pull up to 100 active/recent issues (prioritize same category or nearby)
  const candidates = await Issue.find({
    sourceReportId: { $ne: report._id }
  })
    .select('issueCode title description category status areaLabel location duplicateCount')
    .sort({ createdAt: -1 })
    .limit(100);

  const reportTokens = tokenize(`${report.title} ${report.description} ${report.publicAreaLabel}`);

  const scored: DuplicateSuggestion[] = [];

  for (const issue of candidates) {
    const dist = Math.round(distanceMeters(report.publicLocation.coordinates, issue.location.coordinates));
    const sameCategory = issue.category === report.category;
    const issueTokens = tokenize(`${issue.title} ${issue.description} ${issue.areaLabel}`);
    const textSim = jaccardSimilarity(reportTokens, issueTokens);

    let score = 0;
    const reasons: string[] = [];

    if (sameCategory) {
      score += 0.35;
      reasons.push('Same category');
    }
    if (dist <= 350) {
      score += 0.4;
      reasons.push(`Within ~${dist}m`);
    } else if (dist <= 800) {
      score += 0.25;
      reasons.push(`Nearby (~${dist}m)`);
    } else if (dist <= 1500) {
      score += 0.1;
      reasons.push(`Same district (~${dist}m)`);
    }
    if (textSim >= 0.15) {
      score += Math.min(0.45, textSim * 0.9);
      reasons.push(`Text overlap (${Math.round(textSim * 100)}%)`);
    }

    if (score >= 0.35) {
      const confidence: 'High' | 'Medium' | 'Low' =
        score >= 0.7 ? 'High' : score >= 0.5 ? 'Medium' : 'Low';
      scored.push({
        issueId: String(issue._id),
        issueCode: issue.issueCode,
        title: issue.title,
        category: issue.category,
        status: issue.status,
        areaLabel: issue.areaLabel,
        distanceMeters: dist,
        similarityScore: Math.round(Math.min(1, score) * 100),
        confidence,
        reasons
      });
    }
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  return scored.slice(0, 6);
}
