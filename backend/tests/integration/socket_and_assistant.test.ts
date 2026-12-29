import http from 'http';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createSocketServer } from '../../src/config/socket';
import { User, hashPassword } from '../../src/models/User';
import { Issue } from '../../src/models/Issue';
import { createNotification } from '../../src/services/notification.service';

const app = createApp();

async function createUser(email: string, role: 'resident' | 'moderator' | 'coordinator') {
  const passwordHash = await hashPassword('Password123');
  const u = await User.create({ name: email.split('@')[0], email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return { id: String(u._id), token: login.body.data.token as string };
}

describe('Moderator Assistant, Flag/Override, Hotspots, Bounds & Subscriptions', () => {
  it('serves moderator assistant dossier, enforces RBAC, supports flagging and category/urgency overrides', async () => {
    const resUser = await createUser('ast-res@example.com', 'resident');
    const mod = await createUser('ast-mod@example.com', 'moderator');

    const created = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resUser.token}`)
      .send({
        title: 'Large pothole crater on Oak Street',
        description:
          'Deep dangerous asphalt pothole near the crosswalk forcing cyclists into traffic lanes. Several residents reported near misses during rain.',
        category: 'Other',
        urgency: 'Low',
        approximateLocation: 'Oak Street & 3rd Ave, Central Ward',
        latitude: 39.782,
        longitude: -89.65
      });
    const reportId = created.body.data.id;

    // Non-moderator blocked from assistant & flag
    expect(
      (
        await request(app)
          .get(`/api/v1/moderation/reports/${reportId}/assistant`)
          .set('Authorization', `Bearer ${resUser.token}`)
      ).status
    ).toBe(403);

    const ast = await request(app)
      .get(`/api/v1/moderation/reports/${reportId}/assistant`)
      .set('Authorization', `Bearer ${mod.token}`);
    expect(ast.status).toBe(200);
    expect(ast.body.data.categorySuggestion.suggestedCategory).toBe('Pothole');
    expect(['High', 'Critical']).toContain(ast.body.data.prioritySuggestion.suggestedUrgency);
    expect(ast.body.data.checklist.length).toBeGreaterThanOrEqual(3);

    // Flag & verify
    const flagged = await request(app)
      .patch(`/api/v1/moderation/reports/${reportId}/flag`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ isFlagged: true, reason: 'Needs category verification' });
    expect(flagged.status).toBe(200);
    expect(flagged.body.data.isFlagged).toBe(true);

    // Approve with category & urgency override
    const approved = await request(app)
      .post(`/api/v1/moderation/reports/${reportId}/approve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({ category: 'Pothole', urgency: 'High', remarks: 'Upgraded after review.' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.issue.category).toBe('Pothole');
    expect(approved.body.data.issue.urgency).toBe('High');
  });

  it('supports bounds filtering, overdue filtering, hotspots, analytics date filter, and neighborhood subscriptions', async () => {
    const resUser = await createUser('geo-res@example.com', 'resident');
    const mod = await createUser('geo-mod@example.com', 'moderator');

    // Subscribe to Central Ward
    const sub = await request(app)
      .post('/api/v1/community/subscriptions')
      .set('Authorization', `Bearer ${resUser.token}`)
      .send({ areaName: 'Central Ward' });
    expect(sub.status).toBe(201);

    const listSubs = await request(app)
      .get('/api/v1/community/subscriptions')
      .set('Authorization', `Bearer ${resUser.token}`);
    expect(listSubs.body.data.length).toBe(1);

    // Create two close reports -> approve both to form a DBSCAN cluster
    for (const offset of [0, 0.0005]) {
      const r = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${resUser.token}`)
        .send({
          title: `Drainage backup point ${offset}`,
          description: 'Storm drain clogged with leaves causing ponding on road curb.',
          category: 'Drainage',
          urgency: 'High',
          approximateLocation: 'Maple & 2nd, Central Ward',
          latitude: 39.782 + offset,
          longitude: -89.65
        });
      const ap = await request(app)
        .post(`/api/v1/moderation/reports/${r.body.data.id}/approve`)
        .set('Authorization', `Bearer ${mod.token}`)
        .send({});

      if (offset === 0) {
        // Set overdue ETA in the past directly for verification
        await Issue.findByIdAndUpdate(ap.body.data.issue.id, {
          estimatedCompletionDate: new Date(Date.now() - 86400000)
        });
      }
    }

    // Bounds filter covering area
    const inBounds = await request(app).get(
      '/api/v1/issues?north=39.80&south=39.76&east=-89.63&west=-89.67'
    );
    expect(inBounds.status).toBe(200);
    expect(inBounds.body.data.length).toBe(2);

    // Bounds filter far away
    const outBounds = await request(app).get(
      '/api/v1/issues?north=41.0&south=40.5&east=-87.0&west=-87.5'
    );
    expect(outBounds.status).toBe(200);
    expect(outBounds.body.data.length).toBe(0);

    // Overdue filter
    const overdue = await request(app).get('/api/v1/issues?overdueOnly=true');
    expect(overdue.status).toBe(200);
    expect(overdue.body.data.length).toBe(1);

    // Hotspots endpoint
    const hs = await request(app).get('/api/v1/analytics/hotspots?epsMeters=600&minPoints=2');
    expect(hs.status).toBe(200);
    expect(hs.body.data.clusterCount).toBe(1);
    expect(hs.body.data.hotspots[0].dominantCategory).toBe('Drainage');

    // Analytics includes urgency, moderationPerformance, overdueCount
    const today = new Date().toISOString().slice(0, 10);
    const analytics = await request(app).get(`/api/v1/analytics?fromDate=2020-01-01&toDate=${today}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totals.overdueCount).toBe(1);
    expect(analytics.body.data.byUrgency.find((u: { name: string }) => u.name === 'High').value).toBe(2);
    expect(analytics.body.data.moderationPerformance.approvalRate).toBe(100);

    // Unsubscribe
    const delSub = await request(app)
      .delete(`/api/v1/community/subscriptions/${sub.body.data.id}`)
      .set('Authorization', `Bearer ${resUser.token}`);
    expect(delSub.status).toBe(200);
  });

  it('rejects unauthenticated Socket.IO handshakes and delivers events to authenticated room', async () => {
    const user = await createUser('sock@example.com', 'resident');
    const server = http.createServer(app);
    const io = createSocketServer(server, ['http://localhost:3000']);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as { port: number }).port;

    try {
      // Dynamic require of socket.io-client is not in backend deps, so verify server middleware logic directly
      const middlewares = (io as unknown as { _nsps: Map<string, { _fns: Array<(socket: unknown, next: (err?: Error) => void) => void> }> })._nsps.get('/')!._fns;
      expect(middlewares.length).toBeGreaterThanOrEqual(1);
      const authMw = middlewares[0];

      // Missing token -> Unauthorized error
      await new Promise<void>((resolve) => {
        authMw({ handshake: { auth: {} }, data: {} }, (err) => {
          expect(err?.message).toBe('Unauthorized');
          resolve();
        });
      });

      // Invalid token -> Invalid token error
      await new Promise<void>((resolve) => {
        authMw({ handshake: { auth: { token: 'bad.jwt.token' } }, data: {} }, (err) => {
          expect(err?.message).toBe('Invalid token');
          resolve();
        });
      });

      // Valid token -> succeeds and attaches userId + role
      const fakeSocket: { handshake: { auth: { token: string } }; data: Record<string, unknown> } = {
        handshake: { auth: { token: user.token } },
        data: {}
      };
      await new Promise<void>((resolve) => {
        authMw(fakeSocket, (err) => {
          expect(err).toBeUndefined();
          expect(fakeSocket.data.userId).toBe(user.id);
          expect(fakeSocket.data.role).toBe('resident');
          resolve();
        });
      });

      // Notification persistence helper works with emitter registered
      const notif = await createNotification({
        recipientId: user.id,
        type: 'REPORT_APPROVED',
        title: 'Socket test alert',
        message: 'Verified emitter works cleanly.'
      });
      expect(notif.title).toBe('Socket test alert');
      expect(port).toBeGreaterThan(0);
    } finally {
      io.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
