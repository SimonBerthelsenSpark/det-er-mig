import { beforeEach, describe, expect, it } from 'vitest';
import { setup } from './helpers.js';

let t: ReturnType<typeof setup>;
beforeEach(() => {
  t = setup();
});

async function sendMutual(sid: string, phone = '22334455') {
  const d = await t.svc.createDraft(sid, { phone, recipientLabel: 'Peter', message: 'Hej Peter. Inden vi handler …', mode: 'mutual', senderShare: 'verified_first_name' });
  await t.mitid('sender_verify', 'test-sub-inge', { sid, requestId: d.id });
  return d.id;
}

async function recipientOpens(phone = '22334455') {
  const { lookupToken } = await t.svc.lookupCode(t.lastCode(), 'ip2');
  return t.svc.openRequest(lookupToken, phone);
}

describe('fuldt flow', () => {
  it('gensidig verificering med kvittering', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    const id = await sendMutual(sid);
    expect(t.sms.outbox.at(-1)!.body).not.toContain('http'); // intet link i SMS
    expect(t.sms.outbox.at(-1)!.body).not.toContain('Inden vi handler'); // personlig besked vises ikke i SMS

    const v = await recipientOpens();
    expect(v.senderVerifiedName).toBe('Inge');
    await t.svc.prepareRecipientVerification(v.token, { reply: 'Ja, det er mig.', share: 'verified_first_name' });
    await t.mitid('recipient_verify', 'test-sub-peter', { recipientToken: v.token });

    const r = await t.svc.getRequest(sid, id);
    expect(r.status).toBe('mutually_verified');
    expect(r.recipient?.verifiedName).toBe('Peter');
    expect(r.reply).toBe('Ja, det er mig.');
    expect(await t.svc.verifyReceipt(r.receipt!)).toBe(true);
  });

  it('afviser manipulerede kvitteringer og tilbagekaldte kvitteringer', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    const id = await sendMutual(sid);
    const v = await recipientOpens();
    await t.svc.prepareRecipientVerification(v.token, { reply: 'Ja', share: 'confirmation_only' });
    await t.mitid('recipient_verify', 'test-sub-peter', { recipientToken: v.token });
    const rc = (await t.svc.getRequest(sid, id)).receipt!;
    expect(await t.svc.verifyReceipt({ ...rc, payload: rc.payload.replace('confirmation_only', 'verified_full_name') })).toBe(false);
    const forged = JSON.parse(rc.payload);
    forged.replySha256 = '0'.repeat(64);
    expect(await t.svc.verifyReceipt({ ...rc, payload: JSON.stringify(forged) })).toBe(false);
    await t.svc.revokeReceipt(rc.receiptId, 'test');
    expect(await t.svc.verifyReceipt(rc)).toBe(false);
  });

  it('afsender kan ikke bekræfte sin egen anmodning', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    await t.svc.sendRequest(sid, (await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' })).id);
    const v = await recipientOpens();
    await t.svc.prepareRecipientVerification(v.token, { reply: 'Ja', share: 'confirmation_only' });
    await expect(t.mitid('recipient_verify', 'test-sub-inge', { recipientToken: v.token })).rejects.toMatchObject({ code: 'self_verify' });
  });

  it('gensidig anmodning kan ikke sendes uden frisk MitID', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    const d = await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'mutual' });
    await expect(t.svc.sendRequest(sid, d.id)).rejects.toMatchObject({ code: 'needs_mitid' });
    await expect(t.mitid('sender_verify', 'test-sub-peter', { sid, requestId: d.id })).rejects.toMatchObject({ code: 'identity_mismatch' });
  });

  it('MitID-transaktioner kan ikke genbruges (replay)', async () => {
    const url = new URL(await t.svc.beginMitID('login', { returnTo: '/app' }, undefined, 'ip'));
    const q = `code=test-sub-inge&state=${url.searchParams.get('state')}`;
    await t.svc.finishMitID(q, undefined);
    await expect(t.svc.finishMitID(q, undefined)).rejects.toMatchObject({ code: 'invalid_tx' });
    await expect(t.svc.finishMitID('code=test-sub-inge&state=forfalsket', undefined)).rejects.toMatchObject({ code: 'invalid_tx' });
  });

  it('verificering kræver at modtageren har forberedt (ingen klient-genvej)', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    await t.svc.sendRequest(sid, (await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' })).id);
    const v = await recipientOpens();
    await expect(t.mitid('recipient_verify', 'test-sub-peter', { recipientToken: v.token })).rejects.toMatchObject({ status: 409 });
  });

  it('koden alene giver ikke adgang – telefonnummer skal matche, og forsøg begrænses', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    await t.svc.sendRequest(sid, (await t.svc.createDraft(sid, { phone: '22334455', message: 'Hemmelig', mode: 'recipient_only' })).id);
    const { lookupToken } = await t.svc.lookupCode(t.lastCode(), 'ip2');
    await expect(t.svc.openRequest(lookupToken, '99999999')).rejects.toMatchObject({ code: 'phone_mismatch' });
    await expect(t.svc.openRequest(lookupToken, '99999998')).rejects.toMatchObject({ code: 'phone_mismatch' });
    await expect(t.svc.openRequest(lookupToken, '99999997')).rejects.toMatchObject({ code: 'phone_mismatch' });
    await expect(t.svc.openRequest(lookupToken, '22334455')).rejects.toMatchObject({ code: 'expired' });
  });

  it('brute force på koder bremses', async () => {
    for (let i = 0; i < 10; i++) await expect(t.svc.lookupCode('000000', 'attacker')).rejects.toMatchObject({ code: 'invalid_code' });
    await expect(t.svc.lookupCode('000000', 'attacker')).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('afviste og annullerede anmodninger kan ikke bekræftes, og koden dør', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    const d = await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' });
    await t.svc.sendRequest(sid, d.id);
    const code = t.lastCode();
    await t.svc.cancelRequest(sid, d.id);
    await expect(t.svc.lookupCode(code, 'ip')).rejects.toMatchObject({ code: 'invalid_code' });
  });

  it('udløbne anmodninger', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    const d = await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' });
    await t.svc.sendRequest(sid, d.id);
    const code = t.lastCode();
    await t.store.update('identityRequests', d.id, (r) => ({ ...r!, expiresAt: new Date(Date.now() - 1000).toISOString() }));
    await expect(t.svc.lookupCode(code, 'ip')).rejects.toMatchObject({ code: 'invalid_code' });
    expect((await t.svc.getRequest(sid, d.id)).status).toBe('expired');
  });

  it('andre brugere kan ikke se mine anmodninger', async () => {
    const inge = await t.login('test-sub-inge', 'Inge');
    const aisha = await t.login('test-sub-aisha', 'Aisha');
    const d = await t.svc.createDraft(inge, { phone: '22334455', message: 'Hej', mode: 'recipient_only' });
    await expect(t.svc.getRequest(aisha, d.id)).rejects.toMatchObject({ status: 404 });
    await expect(t.svc.cancelRequest(aisha, d.id)).rejects.toMatchObject({ status: 404 });
    expect(await t.svc.listRequests(aisha)).toHaveLength(0);
  });

  it('blokering stopper nye anmodninger uden at afsløre det', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    await t.svc.sendRequest(sid, (await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' })).id);
    const v = await recipientOpens();
    await t.svc.recipientReport(v.token, 'uønsket', true);
    const before = t.sms.outbox.length;
    const d2 = await t.svc.sendRequest(sid, (await t.svc.createDraft(sid, { phone: '22334455', message: 'Igen', mode: 'recipient_only' })).id);
    expect(d2.status).toBe('failed');
    expect(t.sms.outbox.length).toBe(before);
  });

  it('daglig grænse for anmodninger', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    for (let i = 0; i < 10; i++) await t.svc.createDraft(sid, { phone: `2233${String(4400 + i)}`, message: 'Hej', mode: 'recipient_only' });
    await expect(t.svc.createDraft(sid, { phone: '22339999', message: 'Hej', mode: 'recipient_only' })).rejects.toMatchObject({ status: 429 });
  });

  it('sletning af konto fjerner brugerdata', async () => {
    const sid = await t.login('test-sub-inge', 'Inge');
    await t.svc.createDraft(sid, { phone: '22334455', message: 'Hej', mode: 'recipient_only' });
    await t.svc.deleteAccount(sid);
    expect(await t.store.count('users')).toBe(0);
    expect(await t.store.count('identityRequests')).toBe(0);
    await expect(t.svc.getSession(sid)).resolves.toBeNull();
  });

  it('gemmer aldrig broker-subject i klartekst', async () => {
    await t.login('test-sub-inge', 'Inge');
    const dump = JSON.stringify([...t.store.data.entries()].map(([k, v]) => [k, [...v.values()]]));
    expect(dump).not.toContain('test-sub-inge');
  });
});
