import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';

const app = createApp();

async function createResident(email: string) {
  const passwordHash = await hashPassword('Password123');
  await User.create({ name: email.split('@')[0], email, passwordHash, role: 'resident' });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return { token: login.body.data.token as string, id: login.body.data.user.id as string };
}

describe('Reports API & Ownership Rules', () => {
  it('allows resident to create, view, edit, and delete own pending report', async () => {
    const r1 = await createResident('r1@example.com');

    const created = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${r1.token}`)
      .send({
        title: 'Large pothole on Main Street',
        description: 'Deep pothole near the central intersection causing vehicle swerving.',
        category: 'Pothole',
        urgency: 'High',
        approximateLocation: 'Main Street & 2nd Ave',
        latitude: 39.7821,
        longitude: -89.6502
      });

    expect(created.status).toBe(201);
    const reportId = created.body.data.id;
    expect(created.body.data.moderationStatus).toBe('Pending');

    const updated = await request(app)
      .patch(`/api/v1/reports/${reportId}`)
      .set('Authorization', `Bearer ${r1.token}`)
      .send({ urgency: 'Critical' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.urgency).toBe('Critical');

    const del = await request(app)
      .delete(`/api/v1/reports/${reportId}`)
      .set('Authorization', `Bearer ${r1.token}`);
    expect(del.status).toBe(200);
  });

  it('prevents IDOR: another resident cannot read, edit, or delete someone else report', async () => {
    const r1 = await createResident('owner@example.com');
    const r2 = await createResident('other@example.com');

    const created = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${r1.token}`)
      .send({
        title: 'Broken street lamp near park',
        description: 'Public lamp post has been flickering off every night this week.',
        category: 'Streetlight',
        urgency: 'Medium',
        approximateLocation: 'Oak Park Entrance',
        latitude: 39.784,
        longitude: -89.649
      });
    const reportId = created.body.data.id;

    expect(
      (await request(app).get(`/api/v1/reports/${reportId}`).set('Authorization', `Bearer ${r2.token}`)).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/reports/${reportId}`)
          .set('Authorization', `Bearer ${r2.token}`)
          .send({ title: 'Tampered title here' })
      ).status
    ).toBe(403);
    expect(
      (await request(app).delete(`/api/v1/reports/${reportId}`).set('Authorization', `Bearer ${r2.token}`)).status
    ).toBe(403);
  });

  it('rejects non-image or spoofed file upload', async () => {
    const r1 = await createResident('uploader@example.com');
    const fakeBuffer = Buffer.from('not really a png image at all');

    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${r1.token}`)
      .field('title', 'Drainage grate blocked completely')
      .field('description', 'Water is backing up around the blocked storm drain grate.')
      .field('category', 'Drainage')
      .field('urgency', 'High')
      .field('approximateLocation', 'Pine Street corner')
      .field('latitude', '39.781')
      .field('longitude', '-89.651')
      .attach('photo', fakeBuffer, { filename: 'spoof.png', contentType: 'image/png' });

    expect(res.status).toBe(400);
  });
});
