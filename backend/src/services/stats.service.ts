import { Issue } from '../models/Issue';
import { Report } from '../models/Report';

export async function getPublicStats() {
  const [totalIssues, byStatus, byCategory, byUrgency] = await Promise.all([
    Issue.countDocuments(),
    Issue.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Issue.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Issue.aggregate([{ $group: { _id: '$urgency', count: { $sum: 1 } } }])
  ]);

  const statusCounts: Record<string, number> = {
    Open: 0,
    Assigned: 0,
    'In Progress': 0,
    Resolved: 0
  };
  for (const row of byStatus) {
    statusCounts[row._id as string] = row.count as number;
  }

  const resolvedCount = statusCounts.Resolved || 0;
  const resolutionRate = totalIssues > 0 ? Math.round((resolvedCount / totalIssues) * 100) : 0;

  return {
    totalIssues,
    openIssues: statusCounts.Open,
    assignedIssues: statusCounts.Assigned,
    inProgressIssues: statusCounts['In Progress'],
    resolvedIssues: resolvedCount,
    resolutionRate,
    byStatus: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
    byCategory: byCategory.map((c) => ({ name: c._id as string, value: c.count as number })),
    byUrgency: byUrgency.map((u) => ({ name: u._id as string, value: u.count as number }))
  };
}

export async function getModerationStats() {
  const [byModStatus, byCategory, publicStats] = await Promise.all([
    Report.aggregate([{ $group: { _id: '$moderationStatus', count: { $sum: 1 } } }]),
    Report.aggregate([
      { $match: { moderationStatus: 'Pending' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    getPublicStats()
  ]);

  const modCounts: Record<string, number> = {
    Pending: 0,
    Approved: 0,
    Rejected: 0,
    Duplicate: 0
  };
  for (const row of byModStatus) {
    modCounts[row._id as string] = row.count as number;
  }

  return {
    totalReports: Object.values(modCounts).reduce((a, b) => a + b, 0),
    pending: modCounts.Pending,
    approved: modCounts.Approved,
    rejected: modCounts.Rejected,
    duplicate: modCounts.Duplicate,
    byModerationStatus: Object.entries(modCounts).map(([name, value]) => ({ name, value })),
    pendingByCategory: byCategory.map((c) => ({ name: c._id as string, value: c.count as number })),
    issuesSummary: publicStats
  };
}
