import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';
import { Assignment } from '../../src/models/Assignment';

const app = createApp();

async function createUser(email: string, role: 'resident' | 'moderator' | 'coordinator') {
  const passwordHash = await hashPassword('Password123');
  const u = await User.create({ name: email.split('@')[0], email, passwordHash, role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password123' });
  return { id: String(u._id), token: login.body.data.token as string };
}

describe('Civic Coordinator Assignment, Transitions & History', () => {
  it('enforces strict status lifecycle, supports reassignment, and logs history', async () => {
    const resUser = await createUser('citizen@example.com', 'resident');
    const mod = await createUser('mod@example.com', 'moderator');
    const coord1 = await createUser('coord1@example.com', 'coordinator');
    const coord2 = await createUser('coord2@example.com', 'coordinator');

    const rep = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${resUser.token}`)
      .send({
        title: 'Overflowing garbage bins at park',
        description: 'Three public bins near the south gate are overflowing onto the trail.',
        category: 'Garbage',
        urgency: 'Medium',
        approximateLocation: 'Cedar Park South',
        latitude: 39.7768,
        longitude: -89.6448
      });

    const appRes = await request(app)
      .post(`/api/v1/moderation/reports/${rep.body.data.id}/approve`)
      .set('Authorization', `Bearer ${mod.token}`)
      .send({});
    const issueId = appRes.body.data.issue.id;

    // Residents cannot assign or change status
    expect(
      (
        await request(app)
          .post(`/api/v1/issues/${issueId}/assign`)
          .set('Authorization', `Bearer ${resUser.token}`)
          .send({ assigneeId: coord1.id })
      ).status
    ).toBe(403);

    // Invalid jump: Open -> Resolved must fail
    const badJump = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord1.token}`)
      .send({ status: 'Resolved' });
    expect(badJump.status).toBe(400);

    // Assign Open -> Assigned
    const assigned = await request(app)
      .post(`/api/v1/issues/${issueId}/assign`)
      .set('Authorization', `Bearer ${coord1.token}`)
      .send({ assigneeId: coord1.id, remarks: 'Initial dispatch' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.status).toBe('Assigned');

    // Reassign to coord2
    const reassigned = await request(app)
      .post(`/api/v1/issues/${issueId}/assign`)
      .set('Authorization', `Bearer ${coord1.token}`)
      .send({ assigneeId: coord2.id, remarks: 'Reassigning to eastside crew' });
    expect(reassigned.status).toBe(200);
    expect(reassigned.body.data.assignedTo.id).toBe(coord2.id);

    // Verify Assignment records
    const assignmentDocs = await Assignment.find({ issueId }).sort({ createdAt: 1 });
    expect(assignmentDocs.length).toBe(2);
    expect(assignmentDocs[0].assignmentStatus).toBe('Reassigned');
    expect(assignmentDocs[1].assignmentStatus).toBe('Active');

    // Assigned -> In Progress
    const inProg = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord2.token}`)
      .send({ status: 'In Progress', remarks: 'Crew on site' });
    expect(inProg.status).toBe(200);
    expect(inProg.body.data.status).toBe('In Progress');

    // In Progress -> Resolved
    const resolved = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord2.token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Bins emptied and sanitized.' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.status).toBe('Resolved');

    // Cannot transition out of Resolved
    const reopen = await request(app)
      .patch(`/api/v1/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${coord2.token}`)
      .send({ status: 'Open' });
    expect(reopen.status).toBe(400);

    // Check full status history
    const histRes = await request(app).get(`/api/v1/issues/${issueId}/history`);
    expect(histRes.status).toBe(200);
    const actions = histRes.body.data.map((h: { action: string }) => h.action);
    expect(actions).toEqual([
      'ISSUE_CREATED',
      'ISSUE_ASSIGNED',
      'ISSUE_REASSIGNED',
      'STATUS_CHANGED',
      'STATUS_CHANGED'
    ]);
  });
});
