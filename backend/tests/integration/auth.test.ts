import request from 'supertest';
import { createApp } from '../../src/app';
import { User, hashPassword } from '../../src/models/User';

const app = createApp();

describe('Authentication & Authorization API', () => {
  it('registers a new resident and never leaks passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Taylor Resident',
      email: '  TAYLOR@Example.com  ',
      password: 'Password123',
      neighborhood: 'Westgate'
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('taylor@example.com');
    expect(res.body.data.user.role).toBe('resident');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.token).toBeTruthy();
  });

  it('rejects client-supplied role during registration', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'Password123',
      role: 'moderator'
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    const inDb = await User.findOne({ email: 'sneaky@example.com' });
    expect(inDb).toBeNull();
  });

  it('rejects duplicate email registration case-insensitively', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'First User',
      email: 'dup@example.com',
      password: 'Password123'
    });

    const second = await request(app).post('/api/v1/auth/register').send({
      name: 'Second User',
      email: 'DUP@EXAMPLE.COM',
      password: 'Password123'
    });

    expect(second.status).toBe(409);
  });

  it('logs in with valid credentials and blocks invalid password', async () => {
    const passwordHash = await hashPassword('StrongPass9');
    await User.create({
      name: 'Mod User',
      email: 'mod@example.com',
      passwordHash,
      role: 'moderator'
    });

    const bad = await request(app).post('/api/v1/auth/login').send({
      email: 'mod@example.com',
      password: 'WrongPassword1'
    });
    expect(bad.status).toBe(401);

    const ok = await request(app).post('/api/v1/auth/login').send({
      email: 'mod@example.com',
      password: 'StrongPass9'
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.role).toBe('moderator');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${ok.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('mod@example.com');
  });

  it('allows profile updates and password changes', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Profile User',
      email: 'profile@example.com',
      password: 'OldPassword1'
    });
    const token = reg.body.data.token;

    const patch = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Name', neighborhood: 'Eastside' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.user.name).toBe('Updated Name');

    const chPwd = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });
    expect(chPwd.status).toBe(200);

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'profile@example.com',
      password: 'NewPassword2'
    });
    expect(relogin.status).toBe(200);
  });
});
