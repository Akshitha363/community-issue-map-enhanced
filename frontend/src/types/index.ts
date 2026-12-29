export type UserRole = 'resident' | 'moderator' | 'coordinator';

export type ModerationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Duplicate';

export type IssueStatus = 'Open' | 'Assigned' | 'In Progress' | 'Resolved';

export type UrgencyLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type ReportCategory =
  | 'Pothole'
  | 'Garbage'
  | 'Water Leakage'
  | 'Streetlight'
  | 'Drainage'
  | 'Sidewalk'
  | 'Traffic Signal'
  | 'Other';

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  neighborhood?: string;
  phone?: string;
  isActive?: boolean;
  notificationPrefs?: {
    issueUpdates: boolean;
    areaAlerts: boolean;
    moderationAlerts: boolean;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ReportDTO {
  id: string;
  reportCode?: string;
  reporterId: string;
  reporterName?: string;
  title: string;
  description: string;
  category: ReportCategory;
  subcategory?: string;
  urgency: UrgencyLevel;
  approximateLocation: string;
  publicAreaLabel: string;
  isSensitiveLocation: boolean;
  approximateRadiusMeters: number;
  publicLocation: GeoPoint;
  privateLocation?: GeoPoint;
  hasPhoto: boolean;
  photoUrl: string | null;
  moderationStatus: ModerationStatus;
  moderationRemarks: string;
  moderatedBy: { id: string; name?: string } | null;
  moderatedAt: string | null;
  linkedIssueId: string | null;
  duplicateOfIssueId: string | null;
  isFlagged?: boolean;
  flagReason?: string;
  aiSummary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IssueDTO {
  id: string;
  issueCode: string;
  title: string;
  description: string;
  category: ReportCategory;
  subcategory?: string;
  urgency: UrgencyLevel;
  status: IssueStatus;
  department?: string;
  isEscalated?: boolean;
  escalatedAt?: string | null;
  escalationReason?: string;
  reopenRequestedCount?: number;
  allowedNextStatuses: IssueStatus[];
  areaLabel: string;
  isSensitiveLocation: boolean;
  approximateRadiusMeters: number;
  location: GeoPoint;
  hasPhoto: boolean;
  photoUrl: string | null;
  hasResolutionPhoto?: boolean;
  resolutionPhotoUrl?: string | null;
  estimatedCompletionDate?: string | null;
  aiSummary?: string;
  approvedAt: string;
  assignedTo: { id: string; name?: string } | null;
  assignedAt: string | null;
  latestRemarks: string;
  resolutionNotes: string;
  resolvedAt: string | null;
  duplicateCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntryDTO {
  id: string;
  action: string;
  previousStatus: string | null;
  newStatus: string;
  actorRole?: string;
  actorName?: string;
  actor?: { id: string; name?: string; role?: string };
  remarks: string;
  previousAssignee?: string | null;
  newAssignee?: string | null;
  relatedIssueId?: string | null;
  createdAt: string;
}

export interface PublicStatsDTO {
  totalIssues: number;
  openIssues: number;
  assignedIssues: number;
  inProgressIssues: number;
  resolvedIssues: number;
  resolutionRate: number;
  byStatus: { name: string; value: number }[];
  byCategory: { name: string; value: number }[];
  byUrgency: { name: string; value: number }[];
}

export interface ModerationStatsDTO {
  totalReports: number;
  pending: number;
  approved: number;
  rejected: number;
  duplicate: number;
  byModerationStatus: { name: string; value: number }[];
  pendingByCategory: { name: string; value: number }[];
  issuesSummary: PublicStatsDTO;
}
