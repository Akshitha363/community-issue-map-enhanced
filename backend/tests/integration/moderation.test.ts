import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';
import { Issue } from '../../src/models/Issue';
import { Report } from '../../src/models/Report';
import { StatusHistory } from '../../src/models/StatusHistory';

const app = createApp();

async function createUserToken(email: string, role: 'resident' | 'moderator' | 'coordinator') {
  const passwordHash = await hashPassword('Password123');
  await User.create({ name: role, email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return login.body.data.token as string;
}

describe('Moderation, Exactly-Once Issue Creation, and Duplicate Linking', () => {
  it('blocks residents and coordinators from moderation routes', async () => {
    const resToken = await createUserToken('res@example.com', 'resident');
    const coordToken = await createUserToken('coord@example.com', 'coordinator');

    expect(
      (await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${resToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/moderation/queue').set('Authorization', `Bearer ${coordToken}`)).status
    ).toBe(403);
  });

  it('creates EXACTLY ONE issue on approval even under concurrent requests', async () => {
    const resToken = await createUserToken('r@example.com', 'resident');
    const modToken = await createUserToken('m@example.com', 'moderator');

    const created = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Water pipe leaking near library',
        description: 'Constant clean water flowing across the walkway beside the library.',
        category: 'Water Leakage',
        urgency: 'Critical',
        approximateLocation: 'Library Plaza, Oak St',
        latitude: 39.788,
        longitude: -89.65
      });
    const reportId = created.body.data.id;

    // Fire two concurrent approvals
    const [a1, a2] = await Promise.all([
      request(app)
        .post(`/api/v1/moderation/reports/${reportId}/approve`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ remarks: 'Approved first' }),
      request(app)
        .post(`/api/v1/moderation/reports/${reportId}/approve`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({ remarks: 'Approved second' })
    ]);

    const statuses = [a1.status, a2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const issueCount = await Issue.countDocuments({ sourceReportId: reportId });
    expect(issueCount).toBe(1);

    // Approved report cannot be edited or deleted by resident
    const editAfter = await request(app)
      .patch(`/api/v1/reports/${reportId}`)
      .set('Authorization', `Bearer ${resToken}`)
      .send({ title: 'Should not succeed' });
    expect(editAfter.status).toBe(409);
  });

  it('rejects reports and keeps them hidden from public endpoints', async () => {
    const resToken = await createUserToken('rej-r@example.com', 'resident');
    const modToken = await createUserToken('rej-m@example.com', 'moderator');

    const created = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Private yard dispute complaint',
        description: 'Complaint about a private lawn mower running on Saturday morning.',
        category: 'Other',
        urgency: 'Low',
        approximateLocation: 'Private Court',
        latitude: 39.78,
        longitude: -89.65
      });
    const reportId = created.body.data.id;

    const rej = await request(app)
      .post(`/api/v1/moderation/reports/${reportId}/reject`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ remarks: 'Outside public civic scope.' });
    expect(rej.status).toBe(200);
    expect(rej.body.data.report.moderationStatus).toBe('Rejected');

    const publicList = await request(app).get('/api/v1/issues');
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.length).toBe(0);
  });

  it('links duplicate reports while preserving original report and updating counts', async () => {
    const resToken = await createUserToken('dup-r@example.com', 'resident');
    const modToken = await createUserToken('dup-m@example.com', 'moderator');

    const first = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Deep pothole at Elm & 4th',
        description: 'Dangerous pothole right before the crosswalk on Elm Avenue.',
        category: 'Pothole',
        urgency: 'High',
        approximateLocation: 'Elm Ave & 4th St',
        latitude: 39.7864,
        longitude: -89.6542
      });
    const approveRes = await request(app)
      .post(`/api/v1/moderation/reports/${first.body.data.id}/approve`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ remarks: 'Verified pothole' });
    const issueId = approveRes.body.data.issue.id;

    const second = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Same pothole Elm Ave & 4th',
        description: 'Reporting the same deep pothole near Elm and 4th crosswalk.',
        category: 'Pothole',
        urgency: 'High',
        approximateLocation: 'Elm Ave & 4th St',
        latitude: 39.7865,
        longitude: -89.6541
      });

    // Check suggestion endpoint
    const sug = await request(app)
      .get(`/api/v1/moderation/reports/${second.body.data.id}/potential-duplicates`)
      .set('Authorization', `Bearer ${modToken}`);
    expect(sug.status).toBe(200);
    expect(sug.body.data.length).toBeGreaterThan(0);
    expect(sug.body.data[0].issueId).toBe(issueId);

    const dupRes = await request(app)
      .post(`/api/v1/moderation/reports/${second.body.data.id}/duplicate`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ issueId, remarks: 'Matches existing pothole issue.' });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.issue.duplicateCount).toBe(1);

    const preserved = await Report.findById(second.body.data.id);
    expect(preserved?.moderationStatus).toBe('Duplicate');
    expect(String(preserved?.duplicateOfIssueId)).toBe(issueId);

    const history = await StatusHistory.find({ entityType: 'Issue', entityId: issueId });
    expect(history.some((h) => h.action === 'DUPLICATE_LINKED')).toBe(true);
  });
});
