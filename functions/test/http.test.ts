import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ConsoleSmsProvider } from '../src/sms/ConsoleSmsProvider.js';
import { setup } from './helpers.js';

describe('HTTP-lag', () => {
  const t = setup();
  const app = createApp(t.c, t.svc, new ConsoleSmsProvider('development'));

  it('kræver login', async () => {
    const r = await request(app).get('/api/requests');
    expect(r.status).toBe(401);
  });
  it('afviser fremmed Origin', async () => {
    const r = await request(app).post('/api/respond/lookup').set('Origin', 'https://evil.example').send({ code: '123456' });
    expect(r.status).toBe(403);
  });
  it('kræver CSRF-token på sessionsbaserede kald', async () => {
    const url = new URL(await t.svc.beginMitID('login', { returnTo: '/app' }, undefined, 'ip'));
    const fin = await request(app).post('/api/mitid/finish').send({ query: `code=test-sub-inge&state=${url.searchParams.get('state')}` });
    const cookies = fin.headers['set-cookie'] as unknown as string[];
    expect(cookies.join(';')).toMatch(/dem_sid=.*HttpOnly/);
    const sidCookie = cookies.find((c) => c.startsWith('dem_sid='))!.split(';')[0];
    const csrf = cookies.find((c) => c.startsWith('dem_csrf='))!.split(';')[0].split('=')[1];
    const noCsrf = await request(app).post('/api/me/onboarding').set('Cookie', sidCookie).send({ displayName: 'Inge', acceptedTerms: true, acceptedPrivacy: true });
    expect(noCsrf.status).toBe(403);
    const ok = await request(app).post('/api/me/onboarding').set('Cookie', sidCookie).set('X-CSRF-Token', csrf).send({ displayName: 'Inge', acceptedTerms: true, acceptedPrivacy: true });
    expect(ok.status).toBe(200);
    expect(ok.body.onboarded).toBe(true);
  });
  it('lækker ikke interne fejl', async () => {
    const r = await request(app).post('/api/requests').send({ nonsense: true });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body)).not.toMatch(/stack|at \w+ \(/);
  });
});
