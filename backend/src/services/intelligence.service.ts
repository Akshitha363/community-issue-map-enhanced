import { Issue } from '../models/Issue';
import { ReportCategory, UrgencyLevel } from '../utils/transitions';

/**
 * Clean abstraction for optional external image classification models (e.g., Cloud Vision,
 * TensorFlow/ONNX microservice, or Gemini Vision). When no model endpoint is configured,
 * callers truthfully receive { status: 'unconfigured' } — never fake confidence scores.
 */
export interface ImageClassificationResult {
  status: 'classified' | 'unconfigured';
  provider: string;
  suggestedCategory?: ReportCategory;
  confidence?: number;
  disclaimer: string;
}

export interface IImageClassifier {
  classify(buffer: Buffer, mimeType: string): Promise<ImageClassificationResult>;
}

class UnconfiguredImageClassifier implements IImageClassifier {
  async classify(): Promise<ImageClassificationResult> {
    return {
      status: 'unconfigured',
      provider: 'none',
      disclaimer:
        'Automated image classification is not connected to a trained vision model in this environment. Please verify the category manually.'
    };
  }
}

export const imageClassifier: IImageClassifier = new UnconfiguredImageClassifier();

const CATEGORY_KEYWORDS: Record<ReportCategory, { words: string[]; weight: number }[]> = {
  Pothole: [
    { words: ['pothole', 'crater', 'asphalt', 'tarmac', 'roadway', 'lane', 'bump', 'rut'], weight: 3 },
    { words: ['road', 'street', 'crack', 'surface', 'rim', 'tire', 'cyclist', 'pavement'], weight: 1.5 }
  ],
  Garbage: [
    { words: ['garbage', 'trash', 'litter', 'rubbish', 'dump', 'dumping', 'dustbin', 'bin', 'waste', 'mattress'], weight: 3 },
    { words: ['overflow', 'overflowing', 'smell', 'glass', 'debris', 'recycling', 'pile'], weight: 1.5 }
  ],
  'Water Leakage': [
    { words: ['leak', 'leaking', 'leakage', 'burst', 'pipe', 'main', 'hydrant', 'gushing', 'valve'], weight: 3 },
    { words: ['water', 'puddle', 'wet', 'saturated', 'meter', 'pressure', 'stream'], weight: 1.5 }
  ],
  Streetlight: [
    { words: ['streetlight', 'lamp', 'lamppost', 'lighting', 'bulb', 'flickering', 'darkness'], weight: 3 },
    { words: ['dark', 'pole', 'light', 'night', 'visibility', 'unlit', 'globe', 'led'], weight: 1.5 }
  ],
  Drainage: [
    { words: ['drain', 'drainage', 'sewer', 'sewage', 'culvert', 'grate', 'manhole', 'stormwater'], weight: 3 },
    { words: ['blocked', 'clogged', 'ponding', 'flood', 'flooding', 'rain', 'stagnant', 'odor', 'silt'], weight: 1.5 }
  ],
  Sidewalk: [
    { words: ['sidewalk', 'footpath', 'walkway', 'curb', 'ramp', 'paver', 'wheelchair', 'stroller'], weight: 3 },
    { words: ['slab', 'concrete', 'trip', 'tripping', 'heaved', 'broken', 'uneven', 'pedestrian'], weight: 1.5 }
  ],
  'Traffic Signal': [
    { words: ['signal', 'traffic', 'stoplight', 'crosswalk', 'actuator', 'beacon', 'walk'], weight: 3 },
    { words: ['intersection', 'cycle', 'green', 'red', 'crossing', 'button', 'timing', 'stuck'], weight: 1.5 }
  ],
  Other: [
    { words: ['bench', 'fence', 'graffiti', 'sign', 'tree', 'park', 'railing', 'noise'], weight: 2 }
  ]
};

const CRITICAL_TERMS = ['live wire', 'exposed wire', 'burst main', 'sinkhole', 'collapse', 'sewage spill', 'deep crater', 'gas', 'fire', 'collision'];
const HIGH_TERMS = ['urgent', 'dangerous', 'hazard', 'unsafe', 'flooding', 'completely dark', 'blocked', 'wheelchair', 'school', 'hospital', 'cyclist', 'injury', 'trip', 'deep'];
const LOW_TERMS = ['minor', 'cosmetic', 'small', 'faded', 'slight', 'low'];

export interface CategorySuggestion {
  suggestedCategory: ReportCategory;
  confidence: number;
  matchedTerms: string[];
  alternatives: { category: ReportCategory; score: number }[];
  method: 'weighted_keyword_nlp';
  disclaimer: string;
}

export function suggestCategory(title: string, description: string): CategorySuggestion {
  const combined = `${title} ${description}`.toLowerCase();
  const scores: { category: ReportCategory; score: number; matches: string[] }[] = [];

  for (const [category, groups] of Object.entries(CATEGORY_KEYWORDS) as [
    ReportCategory,
    { words: string[]; weight: number }[]
  ][]) {
    let score = 0;
    const matches: string[] = [];
    for (const group of groups) {
      for (const word of group.words) {
        const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
        if (regex.test(combined)) {
          score += group.weight;
          if (!matches.includes(word)) matches.push(word);
        }
      }
    }
    scores.push({ category, score, matches });
  }

  scores.sort((a, b) => b.score - a.score);
  const totalScore = scores.reduce((sum, s) => sum + s.score, 0);
  const top = scores[0];

  if (!top || top.score === 0) {
    return {
      suggestedCategory: 'Other',
      confidence: 25,
      matchedTerms: [],
      alternatives: [],
      method: 'weighted_keyword_nlp',
      disclaimer:
        'Automated suggestion based on text keywords. Please review and select the most accurate category.'
    };
  }

  const confidence = Math.min(95, Math.max(35, Math.round((top.score / Math.max(totalScore, top.score)) * 100)));

  return {
    suggestedCategory: top.category,
    confidence,
    matchedTerms: top.matches.slice(0, 6),
    alternatives: scores
      .slice(1, 4)
      .filter((s) => s.score > 0)
      .map((s) => ({
        category: s.category,
        score: Math.round((s.score / totalScore) * 100)
      })),
    method: 'weighted_keyword_nlp',
    disclaimer:
      'Automated keyword-based suggestion (not a verified decision). You may change the category before submitting.'
  };
}

export interface PrioritySuggestion {
  suggestedUrgency: UrgencyLevel;
  score: number;
  reasons: string[];
  disclaimer: string;
}

export function suggestPriority(input: {
  title: string;
  description: string;
  category: ReportCategory;
  similarCount?: number;
}): PrioritySuggestion {
  const combined = `${input.title} ${input.description}`.toLowerCase();
  let score = 2; // Baseline Medium
  const reasons: string[] = [];

  if (['Water Leakage', 'Traffic Signal', 'Drainage'].includes(input.category)) {
    score += 1;
    reasons.push(`${input.category} issues commonly affect essential safety or services`);
  }

  const critHit = CRITICAL_TERMS.find((t) => combined.includes(t));
  if (critHit) {
    score += 2.5;
    reasons.push(`Contains high-severity phrase: "${critHit}"`);
  }

  const highHits = HIGH_TERMS.filter((t) => combined.includes(t));
  if (highHits.length > 0) {
    score += Math.min(2, highHits.length * 0.75);
    reasons.push(`Severity indicators detected: ${highHits.slice(0, 3).join(', ')}`);
  }

  const lowHit = LOW_TERMS.find((t) => combined.includes(t));
  if (lowHit && highHits.length === 0 && !critHit) {
    score -= 1;
    reasons.push(`Contains lower-severity term: "${lowHit}"`);
  }

  if (input.similarCount && input.similarCount >= 2) {
    score += 1;
    reasons.push(`${input.similarCount} similar nearby issues already reported`);
  }

  let suggestedUrgency: UrgencyLevel = 'Medium';
  if (score >= 5) suggestedUrgency = 'Critical';
  else if (score >= 3.5) suggestedUrgency = 'High';
  else if (score <= 1.25) suggestedUrgency = 'Low';

  if (reasons.length === 0) {
    reasons.push('Standard neighborhood maintenance profile');
  }

  return {
    suggestedUrgency,
    score: Number(score.toFixed(1)),
    reasons,
    disclaimer:
      'Explainable automated recommendation only. Moderators retain final authority and this does not declare an emergency.'
  };
}

/**
 * Extractive concise summary for moderators reviewing long descriptions.
 * Always preserves the full original description alongside the summary.
 */
export function generateReportSummary(title: string, description: string, maxChars = 190): string {
  const clean = description.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;

  const sentences = clean.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) || [clean];
  if (sentences.length <= 1) {
    return `${clean.slice(0, maxChars - 3).trim()}...`;
  }

  const titleWords = new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );

  const ranked = sentences.map((sentence, idx) => {
    const words = sentence.toLowerCase().split(/\s+/);
    let score = idx === 0 ? 1.5 : 0; // Lead sentence bonus
    for (const w of words) {
      if (titleWords.has(w)) score += 0.6;
      if (HIGH_TERMS.some((ht) => w.includes(ht))) score += 0.8;
    }
    return { sentence, idx, score };
  });

  ranked.sort((a, b) => b.score - a.score);
  const picked = ranked
    .slice(0, 2)
    .sort((a, b) => a.idx - b.idx)
    .map((p) => p.sentence)
    .join(' ');

  return picked.length <= maxChars ? picked : `${picked.slice(0, maxChars - 3).trim()}...`;
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * s2 * s2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

/**
 * Pre-submission duplicate/similar issue check for residents.
 * Queries ONLY approved public Issues (never exposes pending reports!).
 */
export async function checkPreSubmissionDuplicates(input: {
  title: string;
  description: string;
  category?: ReportCategory;
  latitude: number;
  longitude: number;
}) {
  const issues = await Issue.find({ status: { $ne: 'Resolved' } })
    .select('issueCode title description category status areaLabel location duplicateCount')
    .sort({ createdAt: -1 })
    .limit(120);

  const inputTokens = tokenSet(`${input.title} ${input.description}`);
  const origin: [number, number] = [input.longitude, input.latitude];

  const matches = [];
  for (const issue of issues) {
    const dist = Math.round(haversineMeters(origin, issue.location.coordinates));
    const sameCat = input.category ? issue.category === input.category : false;
    const issueTokens = tokenSet(`${issue.title} ${issue.description} ${issue.areaLabel}`);

    let overlap = 0;
    for (const t of inputTokens) {
      if (issueTokens.has(t)) overlap++;
    }
    const union = inputTokens.size + issueTokens.size - overlap;
    const jaccard = union > 0 ? overlap / union : 0;

    let score = 0;
    const reasons: string[] = [];
    if (sameCat) {
      score += 0.35;
      reasons.push('Same category');
    }
    if (dist <= 400) {
      score += 0.4;
      reasons.push(`Within ~${dist}m`);
    } else if (dist <= 900) {
      score += 0.22;
      reasons.push(`Nearby (~${dist}m)`);
    }
    if (jaccard >= 0.12) {
      score += Math.min(0.45, jaccard * 0.95);
      reasons.push(`Text similarity (${Math.round(jaccard * 100)}%)`);
    }

    if (score >= 0.35) {
      matches.push({
        issueId: String(issue._id),
        issueCode: issue.issueCode,
        title: issue.title,
        category: issue.category,
        status: issue.status,
        areaLabel: issue.areaLabel,
        distanceMeters: dist,
        similarityScore: Math.round(Math.min(1, score) * 100),
        reasons
      });
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);
  return matches.slice(0, 5);
}
