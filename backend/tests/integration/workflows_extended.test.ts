import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';
import { Notification } from '../../src/models/Notification';

const app = createApp();

async function createUser(email: string, role: 'resident' | 'moderator' | 'coordinator') {
  const passwordHash = await hashPassword('Password123');
  const u = await User.create({ name: email.split('@')[0], email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return { id: String(u._id), token: login.body.data.token as string };
}

describe('Extended CM-PROJ-038 Workflows', () => {
  it('generates unique reportCode, persists subcategory, assigns department, escalates, and tracks byDepartment analytics', async () => {
    const resident = await createUser('ext-res@example.com', 'resident');
    const mod = await createUser('ext-mod@example.com', 'moderator');
    const coord = await createUser('ext-coord@example.com', 'coordinator');

    const rep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resident.token}`)
      .send({
        title: 'Broken curb valve leaking continuously',
        description: 'Clear water flowing steadily out of curb valve cover onto sidewalk.',
        category: 'Water Leakage',
        subcategory: 'Curb valve leak',
        urgency: 'High',
        approximateLocation: 'Maple Street, Central Ward',
        latitude: 39.782,
        longitude: -89.649
      });
    expect(rep.status).toBe(201);
    expect(rep.body.data.reportCode).toMatch(/^RPT-\d{4}-[0-9A-F]{6}$/);
    expect(rep.body.data.subcategory).toBe('Curb valve leak');

    const approved = await request(app)
      .post(`/api/v1/moderation/reports/${rep.body.data.id}/approve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({});
    const issueId = approved.body.data.issue.id;

    // Assign with department
    const assigned = await request(app)
      .post(`/api/v1/issues/${issueId}/assign`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ assigneeId: coord.id, department: 'Water & Utilities', remarks: 'Main valve check' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.department).toBe('Water & Utilities');

    // Escalate issue
    const esc = await request(app)
      .post(`/api/v1/issues/${issueId}/escalate`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ reason: 'Water loss accelerating near pedestrian crossing.' });
    expect(esc.status).toBe(200);
    expect(esc.body.data.isEscalated).toBe(true);

    // Check analytics byDepartment
    const analytics = await request(app).get('/api/v1/analytics');
    expect(analytics.status).toBe(200);
    const waterDept = analytics.body.data.byDepartment.find(
      (d: { department: string }) => d.department === 'Water & Utilities'
    );
    expect(waterDept).toBeDefined();
    expect(waterDept.active).toBe(1);
    expect(waterDept.escalated).toBe(1);
  });

  it('respects user notificationPrefs and supports resident reopen request -> moderator reopen workflow', async () => {
    const resident = await createUser('reopen-res@example.com', 'resident');
    const subscriber = await createUser('reopen-sub@example.com', 'resident');
    const mod = await createUser('reopen-mod@example.com', 'moderator');
    const coord = await createUser('reopen-coord@example.com', 'coordinator');

    // Disable areaAlerts for subscriber
    const prefRes = await request(app)
      .patch('/api/v1/auth/notification-prefs')
      .set('Authorization', `Bearer ${subscriber.token}`)
      .send({ areaAlerts: false });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.data.user.notificationPrefs.areaAlerts).toBe(false);

    await request(app)
      .post('/api/v1/community/subscriptions')
      .set('Authorization', `Bearer ${subscriber.token}`)
      .send({ areaName: 'Eastside' });

    const rep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resident.token}`)
      .send({
        title: 'Dark footpath lamp on Riverwalk',
        description: 'LED lamp post stays completely dark after dusk along the trail.',
        category: 'Streetlight',
        urgency: 'Medium',
        approximateLocation: 'Riverwalk Trail, Eastside',
        latitude: 39.784,
        longitude: -89.639
      });
    const approved = await request(app)
      .post(`/api/v1/moderation/reports/${rep.body.data.id}/approve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({});
    const issueId = approved.body.data.issue.id;

    // Subscriber opted out of areaAlerts -> 0 AREA_ALERT notifications
    const areaNotifs = await Notification.countDocuments({
      recipientId: subscriber.id,
      type: 'AREA_ALERT'
    });
    expect(areaNotifs).toBe(0);

    // Move issue through to Resolved
    await request(app)
      .post(`/api/v1/issues/${issueId}/assign`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ assigneeId: coord.id, department: 'Electrical & Lighting' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Replaced ballast.' });

    // Resident requests reopen via feedback (cannot reopen directly)
    const fb = await request(app)
      .post(`/api/v1/community/issues/${issueId}/feedback`)
      .set('Authorization', `Bearer ${resident.token}`)
      .send({
        verdict: 'STILL_EXISTS',
        comment: 'Lamp flickered off again the next night.',
        requestReopen: true
      });
    expect(fb.status).toBe(200);

    // Resident blocked from moderator reopen endpoint
    expect(
      (
        await request(app)
          .post(`/api/v1/moderation/issues/${issueId}/reopen`)
          .set('Authorization', `Bearer ${resident.token}`)
          .send({ reason: 'Unauthorized attempt' })
      ).status
    ).toBe(403);

    // Moderator sees reopen queue and reopens issue
    const rq = await request(app)
      .get('/api/v1/moderation/reopen-requests')
      .set('Authorization', `Bearer ${mod.token}`);
    expect(rq.status).toBe(200);
    expect(rq.body.data.some((i: { id: string }) => i.id === issueId)).toBe(true);

    const reopened = await request(app)
      .post(`/api/v1/moderation/issues/${issueId}/reopen`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ reason: 'Confirmed resident report of recurring outage.' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.status).toBe('Open');

    const hist = await request(app).get(`/api/v1/issues/${issueId}/history`);
    expect(hist.body.data.some((h: { action: string }) => h.action === 'ISSUE_REOPENED')).toBe(true);
  });
});
