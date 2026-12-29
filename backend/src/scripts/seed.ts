import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { env } from '../config/env';
import { User, hashPassword } from '../models/User';
import { Report } from '../models/Report';
import { Issue } from '../models/Issue';
import { StatusHistory } from '../models/StatusHistory';
import { createGeoPoint, generalizeCoordinates, sanitizePublicAreaLabel } from '../utils/geo';
import { IssueStatus, ReportCategory, UrgencyLevel } from '../utils/transitions';

const shouldReset = process.argv.includes('--reset');
const seedPassword = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe123!';

interface SeedReportDef {
  title: string;
  description: string;
  category: ReportCategory;
  urgency: UrgencyLevel;
  approximateLocation: string;
  lat: number;
  lng: number;
  isSensitive?: boolean;
  reporterKey: 'resident1' | 'resident2';
  outcome: 'Approved' | 'Pending' | 'Rejected' | 'Duplicate';
  issueCode?: string;
  issueStatus?: IssueStatus;
  assigneeKey?: 'coord1' | 'coord2';
  moderationRemarks?: string;
  latestRemarks?: string;
  resolutionNotes?: string;
  duplicateOfCode?: string;
  daysAgo: number;
}

// Fictional civic district locations (centered around Riverdale Commons demo area)
const SEED_REPORTS: SeedReportDef[] = [
  {
    issueCode: 'CIM-2026-A101',
    title: 'Deep pothole near Elm & 4th crosswalk',
    description:
      'Large pothole approximately 45 cm wide in the eastbound lane just before the pedestrian crosswalk. Several cyclists and compact cars have swerved to avoid it.',
    category: 'Pothole',
    urgency: 'High',
    approximateLocation: 'Elm Avenue & 4th Street, North Quarter',
    lat: 39.7864,
    lng: -89.6542,
    reporterKey: 'resident1',
    outcome: 'Approved',
    issueStatus: 'In Progress',
    assigneeKey: 'coord1',
    moderationRemarks: 'Verified from photo and location context. Prioritized for road crew.',
    latestRemarks: 'Cold-patch crew scheduled; full resurfacing queued for Thursday morning.',
    daysAgo: 9
  },
  {
    issueCode: 'CIM-2026-A102',
    title: 'Overflowing public recycling bins by Cedar Park',
    description:
      'Three communal recycling bins near the south gate of Cedar Park have not been emptied in over four days and wind is blowing cardboard onto the footpath.',
    category: 'Garbage',
    urgency: 'Medium',
    approximateLocation: 'Cedar Park South Gate, Greenway District',
    lat: 39.7768,
    lng: -89.6448,
    reporterKey: 'resident2',
    outcome: 'Approved',
    issueStatus: 'Assigned',
    assigneeKey: 'coord2',
    moderationRemarks: 'Clear public sanitation issue.',
    latestRemarks: 'Assigned to sanitation collection team for extra morning pickup.',
    daysAgo: 6
  },
  {
    issueCode: 'CIM-2026-A103',
    title: 'Clean water leaking along Maple Street curb',
    description:
      'Steady stream of clear water bubbling up from beside the curb valve cover near the Maple Street bus stop, creating standing puddles across the sidewalk.',
    category: 'Water Leakage',
    urgency: 'Critical',
    approximateLocation: 'Maple Street Bus Stop, Central Ward',
    lat: 39.7819,
    lng: -89.6487,
    reporterKey: 'resident1',
    outcome: 'Approved',
    issueStatus: 'In Progress',
    assigneeKey: 'coord1',
    moderationRemarks: 'Urgent water main check requested immediately.',
    latestRemarks: 'Utility inspection team isolated secondary valve; pressure testing underway.',
    daysAgo: 4
  },
  {
    issueCode: 'CIM-2026-A104',
    title: 'Flickering streetlights on Riverbend footbridge',
    description:
      'Two consecutive LED poles on the pedestrian footbridge go completely dark after 8 PM, reducing visibility for evening commuters and joggers.',
    category: 'Streetlight',
    urgency: 'High',
    approximateLocation: 'Riverbend Footbridge, Eastside',
    lat: 39.7842,
    lng: -89.6391,
    reporterKey: 'resident2',
    outcome: 'Approved',
    issueStatus: 'Open',
    moderationRemarks: 'Confirmed non-private public walkway lighting defect.',
    latestRemarks: 'Approved and awaiting coordinator assignment.',
    daysAgo: 3
  },
  {
    issueCode: 'CIM-2026-A105',
    title: 'Blocked storm drain causing ponding after rain',
    description:
      'Heavy leaf buildup and silt are obstructing the storm grate at the corner of Birch Lane and Market Street. Water backs up halfway across the turning lane.',
    category: 'Drainage',
    urgency: 'High',
    approximateLocation: 'Birch Lane & Market Street, Market District',
    lat: 39.7785,
    lng: -89.6584,
    reporterKey: 'resident1',
    outcome: 'Approved',
    issueStatus: 'Assigned',
    assigneeKey: 'coord1',
    moderationRemarks: 'Validated prior to forecasted rainfall.',
    latestRemarks: 'Drainage clearing unit dispatched with vacuum truck.',
    daysAgo: 5
  },
  {
    issueCode: 'CIM-2026-A106',
    title: 'Cracked concrete slab on Oak Street sidewalk',
    description:
      'Heaved concrete slab near the community library entrance creates a tripping hazard of roughly 5 cm, especially difficult for wheelchair and stroller users.',
    category: 'Sidewalk',
    urgency: 'Medium',
    approximateLocation: 'Library Plaza, Oak Street',
    lat: 39.7889,
    lng: -89.6499,
    reporterKey: 'resident2',
    outcome: 'Approved',
    issueStatus: 'Resolved',
    assigneeKey: 'coord2',
    moderationRemarks: 'Accessibility hazard verified.',
    latestRemarks: 'Temporary ramp installed and slab replaced cleanly.',
    resolutionNotes: 'Damaged concrete panel removed, base leveled, and new slip-resistant slab cured and reopened.',
    daysAgo: 14
  },
  {
    issueCode: 'CIM-2026-A107',
    title: 'Delayed pedestrian walk signal at Harbor & 9th',
    description:
      'The east-west pedestrian push button does not trigger a walk phase for two full signal cycles during peak afternoon hours.',
    category: 'Traffic Signal',
    urgency: 'High',
    approximateLocation: 'Harbor Road & 9th Street, Westgate',
    lat: 39.7736,
    lng: -89.6552,
    reporterKey: 'resident1',
    outcome: 'Approved',
    issueStatus: 'Resolved',
    assigneeKey: 'coord1',
    moderationRemarks: 'Traffic safety report verified.',
    latestRemarks: 'Signal controller module replaced and timing re-calibrated.',
    resolutionNotes: 'Faulty pedestrian actuator switch replaced; tested across five consecutive cycles.',
    daysAgo: 18
  },
  {
    issueCode: 'CIM-2026-A108',
    title: 'Dark alley streetlight behind community clinic',
    description:
      'Security lighting along the public walkway beside the clinic entrance is out. Submitting with privacy masking enabled.',
    category: 'Streetlight',
    urgency: 'Medium',
    approximateLocation: '214 Willow Lane near Clinic Walkway',
    lat: 39.7801,
    lng: -89.6612,
    isSensitive: true,
    reporterKey: 'resident2',
    outcome: 'Approved',
    issueStatus: 'Open',
    moderationRemarks: 'Approved with generalized zone coordinates to protect nearby facility privacy.',
    latestRemarks: 'Queued for electrical maintenance review.',
    daysAgo: 2
  },
  {
    issueCode: 'CIM-2026-A109',
    title: 'Illegal furniture dumping near Rail Trail lot',
    description:
      'Two worn mattresses and broken shelving units were left next to the gravel parking perimeter at the north trailhead overnight.',
    category: 'Garbage',
    urgency: 'Low',
    approximateLocation: 'North Rail Trail Parking Lot',
    lat: 39.7918,
    lng: -89.6433,
    reporterKey: 'resident1',
    outcome: 'Approved',
    issueStatus: 'Open',
    moderationRemarks: 'Eligible bulk waste removal issue.',
    latestRemarks: 'Waiting for next bulk-pickup route slot.',
    daysAgo: 2
  },
  {
    issueCode: 'CIM-2026-A110',
    title: 'Standing sewage odor near Pine Creek culvert',
    description:
      'Noticeable stagnant drainage water pooling inside the concrete culvert mouth with debris buildup restricting flow.',
    category: 'Drainage',
    urgency: 'Critical',
    approximateLocation: 'Pine Creek Culvert, South Commons',
    lat: 39.7722,
    lng: -89.6416,
    reporterKey: 'resident2',
    outcome: 'Approved',
    issueStatus: 'Assigned',
    assigneeKey: 'coord2',
    moderationRemarks: 'Escalated to environmental drainage crew.',
    latestRemarks: 'Field crew inspecting culvert grates and testing outflow.',
    daysAgo: 1
  },
  // Duplicate report linked to CIM-2026-A101
  {
    title: 'Second report: bad hole on Elm & 4th',
    description:
      'Same pothole right before the crosswalk on Elm Avenue. Almost bent a bicycle rim riding through it this morning.',
    category: 'Pothole',
    urgency: 'High',
    approximateLocation: 'Elm Avenue near 4th Street intersection',
    lat: 39.7866,
    lng: -89.6540,
    reporterKey: 'resident2',
    outcome: 'Duplicate',
    duplicateOfCode: 'CIM-2026-A101',
    moderationRemarks: 'Matches existing active issue CIM-2026-A101; preserved and linked to avoid split tracking.',
    daysAgo: 7
  },
  // Rejected report
  {
    title: 'Noise complaint about neighbor lawn mower',
    description:
      'The neighbor started mowing their lawn at 9:30 AM on Saturday morning and it interrupted my weekend reading.',
    category: 'Other',
    urgency: 'Low',
    approximateLocation: 'Private backyard, Sycamore Court',
    lat: 39.7851,
    lng: -89.6602,
    reporterKey: 'resident1',
    outcome: 'Rejected',
    moderationRemarks: 'Outside civic infrastructure scope. Daytime residential lawn care does not qualify as a public issue.',
    daysAgo: 8
  },
  // Pending reports for Moderator Queue
  {
    title: 'Cluster of potholes along Sycamore School drop-off',
    description:
      'Three deep surface breaks have formed right along the morning bus pull-in zone making the curb edge rough and unsafe.',
    category: 'Pothole',
    urgency: 'High',
    approximateLocation: 'Sycamore Elementary Drop-Off, North Quarter',
    lat: 39.7878,
    lng: -89.6524,
    reporterKey: 'resident1',
    outcome: 'Pending',
    daysAgo: 1
  },
  {
    title: 'Broken glass scattered beside Fountain Square bench',
    description:
      'Shattered green bottle glass spread across the paved walkway around the west benches where families and pets walk.',
    category: 'Garbage',
    urgency: 'Medium',
    approximateLocation: 'Fountain Square West Walkway',
    lat: 39.7832,
    lng: -89.6515,
    reporterKey: 'resident2',
    outcome: 'Pending',
    daysAgo: 1
  },
  {
    title: 'Low water pressure and damp soil near meter vault',
    description:
      'Grass strip around the municipal water meter box stays saturated even after dry weather. Possible slow underground leak.',
    category: 'Water Leakage',
    urgency: 'Medium',
    approximateLocation: '418 Chestnut Drive, Greenway District',
    lat: 39.7755,
    lng: -89.6476,
    isSensitive: true,
    reporterKey: 'resident1',
    outcome: 'Pending',
    daysAgo: 0
  },
  {
    title: 'Lamp post glass globe cracked at Riverwalk Trail',
    description:
      'The outer protective globe on lamp post #14 near the pavilion is cracked open and rainwater appears to have pooled inside.',
    category: 'Streetlight',
    urgency: 'Low',
    approximateLocation: 'Riverwalk Trail Pavilion, Eastside',
    lat: 39.7824,
    lng: -89.6378,
    reporterKey: 'resident2',
    outcome: 'Pending',
    daysAgo: 0
  }
];

async function upsertUser(data: {
  name: string;
  email: string;
  role: 'resident' | 'moderator' | 'coordinator';
  neighborhood: string;
  phone: string;
  passwordHash: string;
}) {
  const existing = await User.findOne({ email: data.email });
  if (existing) return existing;
  return User.create(data);
}

async function seed() {
  await connectDatabase(env.MONGODB_URI);
  // eslint-disable-next-line no-console
  console.log('Connected to MongoDB for seeding...');

  if (shouldReset) {
    await Promise.all([
      StatusHistory.deleteMany({}),
      Issue.deleteMany({}),
      Report.deleteMany({}),
      User.deleteMany({})
    ]);
    // eslint-disable-next-line no-console
    console.log('Cleared existing collections.');
  }

  const passwordHash = await hashPassword(seedPassword);

  const users = {
    resident1: await upsertUser({
      name: 'Maya Patel',
      email: 'maya.resident@example.com',
      role: 'resident',
      neighborhood: 'North Quarter',
      phone: '555-0101',
      passwordHash
    }),
    resident2: await upsertUser({
      name: 'Devon Brooks',
      email: 'devon.resident@example.com',
      role: 'resident',
      neighborhood: 'Greenway District',
      phone: '555-0102',
      passwordHash
    }),
    moderator: await upsertUser({
      name: 'Elena Morales',
      email: 'moderator@example.com',
      role: 'moderator',
      neighborhood: 'Central Ward',
      phone: '555-0201',
      passwordHash
    }),
    coord1: await upsertUser({
      name: 'Marcus Chen',
      email: 'coordinator@example.com',
      role: 'coordinator',
      neighborhood: 'Central Ward',
      phone: '555-0301',
      passwordHash
    }),
    coord2: await upsertUser({
      name: 'Priya Nair',
      email: 'priya.coordinator@example.com',
      role: 'coordinator',
      neighborhood: 'Eastside',
      phone: '555-0302',
      passwordHash
    })
  };

  const issueByCode = new Map<string, mongoose.Types.ObjectId>();
  let createdReports = 0;
  let createdIssues = 0;

  // First pass: create non-duplicate reports and approved issues
  for (const item of SEED_REPORTS.filter((r) => r.outcome !== 'Duplicate')) {
    const existingReport = await Report.findOne({ title: item.title });
    if (existingReport) {
      if (item.issueCode && existingReport.linkedIssueId) {
        issueByCode.set(item.issueCode, existingReport.linkedIssueId);
      }
      continue;
    }

    const createdAt = new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000);
    const isSensitive = Boolean(item.isSensitive);
    const privateLocation = createGeoPoint(item.lat, item.lng);
    const { point: publicLocation, approximateRadiusMeters } = generalizeCoordinates(
      item.lat,
      item.lng,
      isSensitive
    );
    const publicAreaLabel = sanitizePublicAreaLabel(item.approximateLocation, isSensitive);
    const reporter = users[item.reporterKey];

    const report = await Report.create({
      reporterId: reporter._id,
      title: item.title,
      description: item.description,
      category: item.category,
      urgency: item.urgency,
      approximateLocation: item.approximateLocation,
      publicAreaLabel,
      isSensitiveLocation: isSensitive,
      approximateRadiusMeters,
      privateLocation,
      publicLocation,
      moderationStatus: item.outcome,
      moderationRemarks: item.moderationRemarks,
      moderatedBy: item.outcome === 'Pending' ? undefined : users.moderator._id,
      moderatedAt:
        item.outcome === 'Pending' ? undefined : new Date(createdAt.getTime() + 4 * 3600 * 1000),
      createdAt,
      updatedAt: createdAt
    });
    createdReports++;

    await StatusHistory.create({
      entityType: 'Report',
      entityId: report._id,
      action: 'REPORT_SUBMITTED',
      newStatus: 'Pending',
      actorId: reporter._id,
      actorRole: reporter.role,
      remarks: 'Report submitted by resident.',
      createdAt
    });

    if (item.outcome === 'Rejected') {
      await StatusHistory.create({
        entityType: 'Report',
        entityId: report._id,
        action: 'REPORT_REJECTED',
        previousStatus: 'Pending',
        newStatus: 'Rejected',
        actorId: users.moderator._id,
        actorRole: 'moderator',
        remarks: item.moderationRemarks,
        createdAt: new Date(createdAt.getTime() + 4 * 3600 * 1000)
      });
    }

    if (item.outcome === 'Approved' && item.issueCode) {
      const approvedAt = new Date(createdAt.getTime() + 4 * 3600 * 1000);
      const assignee = item.assigneeKey ? users[item.assigneeKey] : undefined;
      const status = item.issueStatus || 'Open';
      const resolvedAt =
        status === 'Resolved' ? new Date(approvedAt.getTime() + 48 * 3600 * 1000) : undefined;

      const issue = await Issue.create({
        issueCode: item.issueCode,
        sourceReportId: report._id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        status,
        areaLabel: report.publicAreaLabel,
        isSensitiveLocation: isSensitive,
        approximateRadiusMeters,
        location: publicLocation,
        hasPhoto: false,
        approvedBy: users.moderator._id,
        approvedAt,
        assignedTo: assignee?._id,
        assignedBy: assignee ? users.coord1._id : undefined,
        assignedAt: assignee ? new Date(approvedAt.getTime() + 3 * 3600 * 1000) : undefined,
        latestRemarks: item.latestRemarks,
        resolutionNotes: item.resolutionNotes,
        resolvedAt,
        duplicateCount: 0,
        createdAt: approvedAt,
        updatedAt: resolvedAt || approvedAt
      });
      createdIssues++;
      issueByCode.set(item.issueCode, issue._id);

      report.linkedIssueId = issue._id;
      await report.save();

      await StatusHistory.create({
        entityType: 'Report',
        entityId: report._id,
        action: 'REPORT_APPROVED',
        previousStatus: 'Pending',
        newStatus: 'Approved',
        actorId: users.moderator._id,
        actorRole: 'moderator',
        remarks: item.moderationRemarks,
        relatedIssueId: issue._id,
        createdAt: approvedAt
      });

      await StatusHistory.create({
        entityType: 'Issue',
        entityId: issue._id,
        action: 'ISSUE_CREATED',
        newStatus: 'Open',
        actorId: users.moderator._id,
        actorRole: 'moderator',
        remarks: `Issue ${issue.issueCode} created from approved report.`,
        relatedReportId: report._id,
        createdAt: approvedAt
      });

      if (assignee && (status === 'Assigned' || status === 'In Progress' || status === 'Resolved')) {
        const assignTime = new Date(approvedAt.getTime() + 3 * 3600 * 1000);
        await StatusHistory.create({
          entityType: 'Issue',
          entityId: issue._id,
          action: 'ISSUE_ASSIGNED',
          previousStatus: 'Open',
          newStatus: 'Assigned',
          actorId: users.coord1._id,
          actorRole: 'coordinator',
          remarks: `Assigned to ${assignee.name} for field follow-up.`,
          newAssigneeId: assignee._id,
          createdAt: assignTime
        });
      }

      if (status === 'In Progress' || status === 'Resolved') {
        const progressTime = new Date(approvedAt.getTime() + 18 * 3600 * 1000);
        await StatusHistory.create({
          entityType: 'Issue',
          entityId: issue._id,
          action: 'STATUS_CHANGED',
          previousStatus: 'Assigned',
          newStatus: 'In Progress',
          actorId: assignee?._id || users.coord1._id,
          actorRole: 'coordinator',
          remarks: item.latestRemarks || 'Work underway on site.',
          createdAt: progressTime
        });
      }

      if (status === 'Resolved') {
        await StatusHistory.create({
          entityType: 'Issue',
          entityId: issue._id,
          action: 'STATUS_CHANGED',
          previousStatus: 'In Progress',
          newStatus: 'Resolved',
          actorId: assignee?._id || users.coord1._id,
          actorRole: 'coordinator',
          remarks: item.resolutionNotes || 'Issue resolved and verified.',
          createdAt: resolvedAt || new Date()
        });
      }
    }
  }

  // Second pass: duplicate reports
  for (const item of SEED_REPORTS.filter((r) => r.outcome === 'Duplicate')) {
    const existingReport = await Report.findOne({ title: item.title });
    if (existingReport) continue;
    const targetIssueId = item.duplicateOfCode ? issueByCode.get(item.duplicateOfCode) : undefined;
    if (!targetIssueId) continue;

    const createdAt = new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000);
    const { point: publicLocation, approximateRadiusMeters } = generalizeCoordinates(
      item.lat,
      item.lng,
      false
    );
    const reporter = users[item.reporterKey];

    const report = await Report.create({
      reporterId: reporter._id,
      title: item.title,
      description: item.description,
      category: item.category,
      urgency: item.urgency,
      approximateLocation: item.approximateLocation,
      publicAreaLabel: item.approximateLocation,
      isSensitiveLocation: false,
      approximateRadiusMeters,
      privateLocation: createGeoPoint(item.lat, item.lng),
      publicLocation,
      moderationStatus: 'Duplicate',
      moderationRemarks: item.moderationRemarks,
      moderatedBy: users.moderator._id,
      moderatedAt: new Date(createdAt.getTime() + 2 * 3600 * 1000),
      linkedIssueId: targetIssueId,
      duplicateOfIssueId: targetIssueId,
      createdAt,
      updatedAt: createdAt
    });
    createdReports++;

    await Issue.findByIdAndUpdate(targetIssueId, { $inc: { duplicateCount: 1 } });

    await StatusHistory.create([
      {
        entityType: 'Report',
        entityId: report._id,
        action: 'REPORT_SUBMITTED',
        newStatus: 'Pending',
        actorId: reporter._id,
        actorRole: reporter.role,
        remarks: 'Report submitted by resident.',
        createdAt
      },
      {
        entityType: 'Report',
        entityId: report._id,
        action: 'REPORT_MARKED_DUPLICATE',
        previousStatus: 'Pending',
        newStatus: 'Duplicate',
        actorId: users.moderator._id,
        actorRole: 'moderator',
        remarks: item.moderationRemarks,
        relatedIssueId: targetIssueId,
        createdAt: new Date(createdAt.getTime() + 2 * 3600 * 1000)
      },
      {
        entityType: 'Issue',
        entityId: targetIssueId,
        action: 'DUPLICATE_LINKED',
        previousStatus: 'In Progress',
        newStatus: 'In Progress',
        actorId: users.moderator._id,
        actorRole: 'moderator',
        remarks: item.moderationRemarks,
        relatedReportId: report._id,
        createdAt: new Date(createdAt.getTime() + 2 * 3600 * 1000)
      }
    ]);
  }

  // eslint-disable-next-line no-console
  console.log(`Seed complete: created ${createdReports} reports and ${createdIssues} issues.`);
  // eslint-disable-next-line no-console
  console.log('Seed accounts (all fictional, password from SEED_DEFAULT_PASSWORD):');
  // eslint-disable-next-line no-console
  console.log('  Resident:    maya.resident@example.com');
  // eslint-disable-next-line no-console
  console.log('  Resident:    devon.resident@example.com');
  // eslint-disable-next-line no-console
  console.log('  Moderator:   moderator@example.com');
  // eslint-disable-next-line no-console
  console.log('  Coordinator: coordinator@example.com');
  // eslint-disable-next-line no-console
  console.log('  Coordinator: priya.coordinator@example.com');

  await disconnectDatabase();
}

seed().catch(async (err) => {
  // eslint-disable-next-line no-console
  console.error('Seed failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
