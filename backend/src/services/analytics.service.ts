import { Issue } from '../models/Issue';
import { Report } from '../models/Report';
import { ResolutionFeedback } from '../models/ResolutionFeedback';

export async function getAdvancedAnalytics(options?: { fromDate?: string; toDate?: string }) {
  const now = new Date();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const dateFilter: Record<string, Date> = {};
  if (options?.fromDate) {
    const d = new Date(options.fromDate);
    if (!Number.isNaN(d.getTime())) dateFilter.$gte = d;
  }
  if (options?.toDate) {
    const d = new Date(options.toDate);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      dateFilter.$lte = d;
    }
  }
  const hasDateFilter = Object.keys(dateFilter).length > 0;
  const reportMatch = hasDateFilter ? { createdAt: dateFilter } : {};
  const issueMatch = hasDateFilter ? { approvedAt: dateFilter } : {};

  const [
    totalReports,
    reportByModStatus,
    issues,
    recentReportsTrend,
    resolutionTrendRaw,
    feedbackSummary,
    moderatedReportsCount,
    flaggedCount
  ] = await Promise.all([
    Report.countDocuments(reportMatch),
    Report.aggregate([{ $match: reportMatch }, { $group: { _id: '$moderationStatus', count: { $sum: 1 } } }]),
    Issue.find(issueMatch)
      .populate('assignedTo', 'name')
      .select('issueCode title category urgency status department isEscalated areaLabel approvedAt resolvedAt estimatedCompletionDate assignedTo duplicateCount'),
    Report.aggregate([
      { $match: hasDateFilter ? reportMatch : { createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]),
    Issue.aggregate([
      {
        $match: {
          status: 'Resolved',
          resolvedAt: { $exists: true, ...(hasDateFilter ? dateFilter : { $gte: sixMonthsAgo }) }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$resolvedAt' },
            month: { $month: '$resolvedAt' }
          },
          resolved: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]),
    ResolutionFeedback.aggregate([{ $group: { _id: '$verdict', count: { $sum: 1 } } }]),
    Report.countDocuments({ ...reportMatch, moderationStatus: { $in: ['Approved', 'Rejected', 'Duplicate'] } }),
    Report.countDocuments({ ...reportMatch, isFlagged: true })
  ]);

  const modCounts: Record<string, number> = {
    Pending: 0,
    Approved: 0,
    Rejected: 0,
    Duplicate: 0
  };
  for (const r of reportByModStatus) {
    modCounts[r._id as string] = r.count as number;
  }

  const statusCounts: Record<string, number> = {
    Open: 0,
    Assigned: 0,
    'In Progress': 0,
    Resolved: 0
  };
  const categoryMap = new Map<string, { count: number; resolved: number; totalHours: number }>();
  const urgencyCounts: Record<string, number> = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  const areaMap = new Map<string, { total: number; unresolved: number }>();
  const workloadMap = new Map<string, { name: string; active: number; resolved: number }>();
  const departmentMap = new Map<string, { department: string; active: number; resolved: number; escalated: number }>();
  const recurringMap = new Map<string, { area: string; category: string; count: number }>();

  let highPriorityCount = 0;
  let overdueCount = 0;
  let resolvedDurationHoursSum = 0;
  let resolvedWithDurationCount = 0;

  for (const issue of issues) {
    statusCounts[issue.status] = (statusCounts[issue.status] || 0) + 1;
    urgencyCounts[issue.urgency] = (urgencyCounts[issue.urgency] || 0) + 1;

    if (issue.urgency === 'High' || issue.urgency === 'Critical') {
      highPriorityCount++;
    }

    if (
      issue.status !== 'Resolved' &&
      issue.estimatedCompletionDate &&
      issue.estimatedCompletionDate.getTime() < now.getTime()
    ) {
      overdueCount++;
    }

    // Category stats
    const catEntry = categoryMap.get(issue.category) || { count: 0, resolved: 0, totalHours: 0 };
    catEntry.count += 1;
    if (issue.status === 'Resolved') {
      catEntry.resolved += 1;
      if (issue.resolvedAt && issue.approvedAt) {
        const hrs = Math.max(0, (issue.resolvedAt.getTime() - issue.approvedAt.getTime()) / 3600000);
        catEntry.totalHours += hrs;
        resolvedDurationHoursSum += hrs;
        resolvedWithDurationCount++;
      }
    }
    categoryMap.set(issue.category, catEntry);

    // Area stats (normalize district snippet after comma or full label)
    const areaKey = issue.areaLabel.includes(',')
      ? issue.areaLabel.split(',').slice(-1)[0].trim()
      : issue.areaLabel.trim();
    const areaEntry = areaMap.get(areaKey) || { total: 0, unresolved: 0 };
    areaEntry.total += 1;
    if (issue.status !== 'Resolved') areaEntry.unresolved += 1;
    areaMap.set(areaKey, areaEntry);

    // Recurring hotspot key: area + category
    const recKey = `${areaKey}::${issue.category}`;
    const recEntry = recurringMap.get(recKey) || { area: areaKey, category: issue.category, count: 0 };
    recEntry.count += 1 + (issue.duplicateCount || 0);
    recurringMap.set(recKey, recEntry);

    // Coordinator workload
    if (issue.assignedTo && typeof issue.assignedTo === 'object' && 'name' in issue.assignedTo) {
      const id = String((issue.assignedTo as { _id: unknown })._id);
      const name = (issue.assignedTo as { name?: string }).name || 'Coordinator';
      const w = workloadMap.get(id) || { name, active: 0, resolved: 0 };
      if (issue.status === 'Resolved') w.resolved += 1;
      else w.active += 1;
      workloadMap.set(id, w);
    }

    // Department performance
    if (issue.department) {
      const d = departmentMap.get(issue.department) || {
        department: issue.department,
        active: 0,
        resolved: 0,
        escalated: 0
      };
      if (issue.status === 'Resolved') d.resolved += 1;
      else d.active += 1;
      if (issue.isEscalated) d.escalated += 1;
      departmentMap.set(issue.department, d);
    }
  }

  const totalIssues = issues.length;
  const resolvedIssues = statusCounts.Resolved || 0;
  const resolutionRate = totalIssues > 0 ? Math.round((resolvedIssues / totalIssues) * 100) : 0;
  const avgResolutionHours =
    resolvedWithDurationCount > 0
      ? Number((resolvedDurationHoursSum / resolvedWithDurationCount).toFixed(1))
      : null;

  const byCategory = Array.from(categoryMap.entries())
    .map(([name, v]) => ({
      name,
      value: v.count,
      resolved: v.resolved,
      avgResolutionHours: v.resolved > 0 ? Number((v.totalHours / v.resolved).toFixed(1)) : null
    }))
    .sort((a, b) => b.value - a.value);

  const byArea = Array.from(areaMap.entries())
    .map(([area, v]) => ({ area, total: v.total, unresolved: v.unresolved }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const recurringHotspots = Array.from(recurringMap.values())
    .filter((r) => r.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const monthlyTrends = recentReportsTrend.map((m) => ({
    month: `${m._id.year}-${String(m._id.month).padStart(2, '0')}`,
    reports: m.count as number
  }));

  const resolutionTrends = resolutionTrendRaw.map((m) => ({
    month: `${m._id.year}-${String(m._id.month).padStart(2, '0')}`,
    resolved: m.resolved as number
  }));

  const approvalRate =
    moderatedReportsCount > 0 ? Math.round((modCounts.Approved / moderatedReportsCount) * 100) : 0;
  const duplicateRate =
    moderatedReportsCount > 0 ? Math.round((modCounts.Duplicate / moderatedReportsCount) * 100) : 0;

  const coordinatorWorkload = Array.from(workloadMap.values()).sort(
    (a, b) => b.active + b.resolved - (a.active + a.resolved)
  );

  const byDepartment = Array.from(departmentMap.values()).sort(
    (a, b) => b.active + b.resolved - (a.active + a.resolved)
  );

  // Transparent data-driven insights (no fabricated stats)
  const insights: string[] = [];
  if (byCategory.length > 0) {
    insights.push(
      `Most reported category: ${byCategory[0].name} (${byCategory[0].value} approved issue${byCategory[0].value === 1 ? '' : 's'}).`
    );
  }
  const unresolvedAreas = [...byArea].sort((a, b) => b.unresolved - a.unresolved);
  if (unresolvedAreas.length > 0 && unresolvedAreas[0].unresolved > 0) {
    insights.push(
      `Highest unresolved count: ${unresolvedAreas[0].area} (${unresolvedAreas[0].unresolved} active issue${unresolvedAreas[0].unresolved === 1 ? '' : 's'}).`
    );
  }
  if (avgResolutionHours !== null) {
    insights.push(
      `Average approval-to-resolution time across ${resolvedWithDurationCount} resolved issue${resolvedWithDurationCount === 1 ? '' : 's'}: ${avgResolutionHours} hours.`
    );
  }
  if (recurringHotspots.length > 0) {
    insights.push(
      `Top recurring hotspot: ${recurringHotspots[0].category} in ${recurringHotspots[0].area} (${recurringHotspots[0].count} combined reports & duplicates).`
    );
  }
  if (overdueCount > 0) {
    insights.push(`${overdueCount} active issue${overdueCount === 1 ? ' is' : 's are'} past estimated completion date.`);
  }

  let confirmedResolvedCount = 0;
  let stillExistsCount = 0;
  for (const row of feedbackSummary) {
    if (row._id === 'CONFIRMED_RESOLVED') confirmedResolvedCount = row.count as number;
    if (row._id === 'STILL_EXISTS') stillExistsCount = row.count as number;
  }

  return {
    totals: {
      totalReports,
      pendingReports: modCounts.Pending,
      approvedReports: modCounts.Approved,
      rejectedReports: modCounts.Rejected,
      duplicateReports: modCounts.Duplicate,
      totalIssues,
      openIssues: statusCounts.Open,
      assignedIssues: statusCounts.Assigned,
      inProgressIssues: statusCounts['In Progress'],
      resolvedIssues,
      highPriorityCount,
      overdueCount,
      resolutionRate,
      avgResolutionHours
    },
    byStatus: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
    byModerationStatus: Object.entries(modCounts).map(([name, value]) => ({ name, value })),
    byUrgency: Object.entries(urgencyCounts).map(([name, value]) => ({ name, value })),
    byCategory,
    byArea,
    monthlyTrends,
    resolutionTrends,
    recurringHotspots,
    coordinatorWorkload,
    byDepartment,
    moderationPerformance: {
      reviewedCount: moderatedReportsCount,
      pendingCount: modCounts.Pending,
      flaggedCount,
      approvalRate,
      duplicateRate
    },
    communityFeedback: {
      confirmedResolvedCount,
      stillExistsCount
    },
    insights
  };
}
