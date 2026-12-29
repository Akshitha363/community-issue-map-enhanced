import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';

const app = createApp();

async function createUser(email: string, role: 'resident' | 'moderator' | 'coordinator') {
  const passwordHash = await hashPassword('Password123');
  const u = await User.create({ name: email.split('@')[0], email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return { id: String(u._id), token: login.body.data.token as string };
}

describe('Intelligence, Notifications, Community Engagement & Analytics', () => {
  it('returns explainable category, priority, summary, and duplicate suggestions', async () => {
    const sug = await request(app).post('/api/v1/intelligence/suggest').send({
      title: 'Burst water pipe flooding sidewalk near school',
      description:
        'Clean water is gushing from a broken main valve near the elementary school drop-off zone. It creates a dangerous puddle blocking pedestrians and strollers from using the sidewalk safely.'
    });
    expect(sug.status).toBe(200);
    expect(sug.body.data.category.suggestedCategory).toBe('Water Leakage');
    expect(['High', 'Critical']).toContain(sug.body.data.priority.suggestedUrgency);
    expect(sug.body.data.summary.text.length).toBeGreaterThan(10);

    // Image classifier truthfully reports unconfigured when no vision model is attached
    const resUser = await createUser('img-res@example.com', 'resident');
    const cls = await request(app)
      .post('/api/v1/intelligence/classify-image')
      .set('Authorization', `Bearer ${resUser.token}`);
    expect(cls.status).toBe(200);
    expect(cls.body.data.status).toBe('unconfigured');
  });

  it('persists notifications across full lifecycle, supports follow & resolution feedback, and aggregates real analytics', async () => {
    const resident = await createUser('flow-res@example.com', 'resident');
    const neighbor = await createUser('flow-nbr@example.com', 'resident');
    const mod = await createUser('flow-mod@example.com', 'moderator');
    const coord = await createUser('flow-coord@example.com', 'coordinator');

    // Resident submits report -> moderator notified & resident notified
    const rep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resident.token}`)
      .send({
        title: 'Blocked storm drain on Birch Lane',
        description: 'Heavy leaf buildup and silt completely blocking the storm drain grate after rain.',
        category: 'Drainage',
        urgency: 'High',
        approximateLocation: 'Birch Lane, Market District',
        latitude: 39.7785,
        longitude: -89.6584
      });
    expect(rep.status).toBe(201);

    const modNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${mod.token}`);
    expect(modNotifs.status).toBe(200);
    expect(modNotifs.body.meta.unreadCount).toBeGreaterThanOrEqual(1);

    // Pre-submission duplicate check sees approved issue once approved
    const approved = await request(app)
      .post(`/api/v1/moderation/reports/${rep.body.data.id}/approve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ remarks: 'Verified drain obstruction.' });
    const issueId = approved.body.data.issue.id;

    const dupCheck = await request(app).post('/api/v1/intelligence/check-duplicates').send({
      title: 'Storm drain clogged on Birch Lane',
      description: 'Same blocked drain near Birch Lane collecting water.',
      category: 'Drainage',
      latitude: 39.7786,
      longitude: -89.6583
    });
    expect(dupCheck.status).toBe(200);
    expect(dupCheck.body.data.length).toBeGreaterThan(0);

    // Neighbor follows the issue
    const fol = await request(app)
      .post(`/api/v1/community/issues/${issueId}/follow`)
      .set('Authorization', `Bearer ${neighbor.token}`);
    expect(fol.status).toBe(200);
    expect(fol.body.data.isFollowing).toBe(true);

    // Coordinator assigns -> progresses -> resolves
    await request(app)
      .post(`/api/v1/issues/${issueId}/assign`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ assigneeId: coord.id });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ status: 'In Progress' });
    await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord.token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Grate cleared and flushed.' });

    // Resident confirms resolution feedback
    const fb = await request(app)
      .post(`/api/v1/community/issues/${issueId}/feedback`)
      .set('Authorization', `Bearer ${resident.token}`)
      .send({ verdict: 'CONFIRMED_RESOLVED', comment: 'Draining cleanly now.' });
    expect(fb.status).toBe(200);
    expect(fb.body.data.confirmedCount).toBe(1);

    // Mark all read on resident notifications
    const readAll = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${resident.token}`);
    expect(readAll.status).toBe(200);

    // Neighbor should have received notifications for follow updates
    const nbrNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${neighbor.token}`);
    expect(nbrNotifs.body.data.length).toBeGreaterThanOrEqual(2);

    // Real DB analytics reflect the resolved issue & feedback
    const analytics = await request(app).get('/api/v1/analytics');
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totals.resolvedIssues).toBe(1);
    expect(analytics.body.data.communityFeedback.confirmedResolvedCount).toBe(1);
    expect(analytics.body.data.insights.length).toBeGreaterThan(0);
  });
});
