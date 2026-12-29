export const ISSUE_STATUSES = ['Open', 'Assigned', 'In Progress', 'Resolved'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const MODERATION_STATUSES = ['Pending', 'Approved', 'Rejected', 'Duplicate'] as const;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

export const REPORT_CATEGORIES = [
  'Pothole',
  'Garbage',
  'Water Leakage',
  'Streetlight',
  'Drainage',
  'Sidewalk',
  'Traffic Signal',
  'Other'
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const URGENCY_LEVELS = ['Low', 'Medium', 'High', 'Critical'] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const USER_ROLES = ['resident', 'moderator', 'coordinator'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const DEPARTMENTS = [
  'Roads & Paving',
  'Sanitation & Waste',
  'Water & Utilities',
  'Electrical & Lighting',
  'Stormwater & Drainage',
  'Sidewalks & Accessibility',
  'Traffic & Signals',
  'Parks & Public Works'
] as const;
export type Department = (typeof DEPARTMENTS)[number];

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

/**
 * Strict allowed transitions for Civic Coordinators:
 * Open -> Assigned -> In Progress -> Resolved
 */
const ALLOWED_ISSUE_TRANSITIONS: Record<IssueStatus, IssueStatus[]> = {
  Open: ['Assigned'],
  Assigned: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: []
};

export function canTransitionIssueStatus(from: IssueStatus, to: IssueStatus): boolean {
  return ALLOWED_ISSUE_TRANSITIONS[from].includes(to);
}

export function getAllowedNextStatuses(from: IssueStatus): IssueStatus[] {
  return [...ALLOWED_ISSUE_TRANSITIONS[from]];
}
