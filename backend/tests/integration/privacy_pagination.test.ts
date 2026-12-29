import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';

const app = createApp();

async function createUserToken(email: string, role: 'resident' | 'moderator') {
  const passwordHash = await hashPassword('Password123');
  await User.create({ name: email, email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return login.body.data.token as string;
}

describe('Public Location Privacy, Unapproved Filtering & Pagination', () => {
  it('hides exact coordinates, sensitive addresses, reporter PII, and pending reports from public API', async () => {
    const resToken = await createUserToken('priv-res@example.com', 'resident');
    const modToken = await createUserToken('priv-mod@example.com', 'moderator');

    const exactLat = 39.780143;
    const exactLng = -89.661289;

    // Report 1: Approved with sensitive location masking
    const r1 = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Dark walkway behind health clinic',
        description: 'Exterior safety lamp is out along the rear pedestrian walkway.',
        category: 'Streetlight',
        urgency: 'Medium',
        approximateLocation: '214 Willow Lane',
        latitude: exactLat,
        longitude: exactLng,
        isSensitiveLocation: true
      });
    await request(app)
      .post(`/api/v1/moderation/reports/${r1.body.data.id}/approve`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({});

    // Report 2: Still pending — MUST NOT appear publicly
    await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resToken}`)
      .send({
        title: 'Pending secret pothole report',
        description: 'This report has not been approved yet and must stay hidden.',
        category: 'Pothole',
        urgency: 'Low',
        approximateLocation: 'Hidden Street',
        latitude: 39.781,
        longitude: -89.65
      });

    const pub = await request(app).get('/api/v1/issues');
    expect(pub.status).toBe(200);
    expect(pub.body.data.length).toBe(1);

    const issue = pub.body.data[0];
    expect(issue.title).toBe('Dark walkway behind health clinic');
    expect(issue.privateLocation).toBeUndefined();
    expect(issue.reporterId).toBeUndefined();
    expect(issue.reporterEmail).toBeUndefined();
    expect(issue.areaLabel).not.toContain('214');
    expect(issue.approximateRadiusMeters).toBe(450);
    expect(issue.location.coordinates[0]).not.toBe(exactLng);
    expect(issue.location.coordinates[1]).not.toBe(exactLat);
  });

  it('paginates public issues and validates ObjectId parameters', async () => {
    const resToken = await createUserToken('pg-res@example.com', 'resident');
    const modToken = await createUserToken('pg-mod@example.com', 'moderator');

    for (let i = 1; i <= 5; i++) {
      const rep = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${resToken}`)
        .send({
          title: `Sample sidewalk crack #${i}`,
          description: 'Tripping hazard on public pedestrian walkway needing leveling.',
          category: 'Sidewalk',
          urgency: 'Low',
          approximateLocation: `District Block ${i}`,
          latitude: 39.78 + i * 0.001,
          longitude: -89.65
        });
      await request(app)
        .post(`/api/v1/moderation/reports/${rep.body.data.id}/approve`)
        .set('Authorization', `Bearer ${modToken}`)
        .send({});
    }

    const p1 = await request(app).get('/api/v1/issues?page=1&limit=2');
    expect(p1.status).toBe(200);
    expect(p1.body.data.length).toBe(2);
    expect(p1.body.meta.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNext: true,
      hasPrev: false
    });

    const invalidId = await request(app).get('/api/v1/issues/not-a-valid-id');
    expect(invalidId.status).toBe(400);
  });
});
