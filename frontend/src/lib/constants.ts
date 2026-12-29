import { IssueStatus, ModerationStatus, ReportCategory, UrgencyLevel } from '@/types';

export const REPORT_CATEGORIES: ReportCategory[] = [
  'Pothole',
  'Garbage',
  'Water Leakage',
  'Streetlight',
  'Drainage',
  'Sidewalk',
  'Traffic Signal',
  'Other'
];

export const URGENCY_LEVELS: UrgencyLevel[] = ['Low', 'Medium', 'High', 'Critical'];

export const DEPARTMENTS = [
  'Roads & Paving',
  'Sanitation & Waste',
  'Water & Utilities',
  'Electrical & Lighting',
  'Stormwater & Drainage',
  'Sidewalks & Accessibility',
  'Traffic & Signals',
  'Parks & Public Works'
];

export const CATEGORY_SUBCATEGORIES: Record<ReportCategory, string[]> = {
  Pothole: ['Deep crater', 'Surface cracking', 'Edge collapse', 'Utility trench dip'],
  Garbage: ['Overflowing bin', 'Illegal dumping', 'Missed pickup', 'Hazardous glass/debris'],
  'Water Leakage': ['Pipe burst', 'Curb valve leak', 'Meter vault seepage', 'Hydrant leak'],
  Streetlight: ['Lamp out', 'Flickering pole', 'Damaged globe', 'Exposed wiring'],
  Drainage: ['Blocked storm grate', 'Standing ponding', 'Culvert obstruction', 'Sewage odor'],
  Sidewalk: ['Heaved concrete slab', 'Cracked pavement', 'Blocked curb ramp', 'Missing tile'],
  'Traffic Signal': ['Button unresponsive', 'Light stuck', 'Timing issue', 'Damaged housing'],
  Other: ['Park bench/fixture', 'Public signage', 'Fencing/railing', 'General hazard']
};

export const ISSUE_STATUSES: IssueStatus[] = ['Open', 'Assigned', 'In Progress', 'Resolved'];

export const MODERATION_STATUSES: ModerationStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Duplicate'
];

export const MAP_DEFAULT_LAT = Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_LAT) || 39.7817;
export const MAP_DEFAULT_LNG = Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_LNG) || -89.6501;
export const MAP_DEFAULT_ZOOM = Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_ZOOM) || 13;

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1'
).replace(/\/$/, '');

export const CATEGORY_META: Record<
  ReportCategory,
  { color: string; bgClass: string; textClass: string; borderClass: string; short: string }
> = {
  Pothole: {
    color: '#d97706',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-200',
    short: 'PH'
  },
  Garbage: {
    color: '#15803d',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
    short: 'GB'
  },
  'Water Leakage': {
    color: '#0284c7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-700',
    borderClass: 'border-sky-200',
    short: 'WL'
  },
  Streetlight: {
    color: '#7c3aed',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-700',
    borderClass: 'border-violet-200',
    short: 'SL'
  },
  Drainage: {
    color: '#0f766e',
    bgClass: 'bg-teal-50',
    textClass: 'text-teal-700',
    borderClass: 'border-teal-200',
    short: 'DR'
  },
  Sidewalk: {
    color: '#64748b',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
    short: 'SW'
  },
  'Traffic Signal': {
    color: '#dc2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-700',
    borderClass: 'border-red-200',
    short: 'TS'
  },
  Other: {
    color: '#475569',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-200',
    short: 'OT'
  }
};

export const ISSUE_STATUS_STYLES: Record<IssueStatus, string> = {
  Open: 'bg-blue-50 text-blue-700 border-blue-200',
  Assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const MODERATION_STATUS_STYLES: Record<ModerationStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Duplicate: 'bg-purple-50 text-purple-700 border-purple-200'
};

export const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Medium: 'bg-sky-50 text-sky-700 border-sky-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Critical: 'bg-red-50 text-red-700 border-red-200'
};
