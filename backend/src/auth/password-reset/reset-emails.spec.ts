import { passwordChangedEmail, resetLinkEmail } from './reset-emails.js';

const LINK = 'http://localhost:3001/reset-password#abc_DEF-123';

describe('password reset emails', () => {
  it('the link email, in Arabic: right to left, the link in both versions, the address kept whole', () => {
    const email = resetLinkEmail({ email: 'owner@agency.dz', name: 'سمير', language: 'ar' }, LINK);
    expect(email.to).toBe('owner@agency.dz');
    expect(email.subject).toBe('إعادة تعيين كلمة المرور – منصة النزلاء');
    expect(email.text).toContain('مرحباً سمير،');
    expect(email.text).toContain(LINK);
    expect(email.text).toContain('خلال 30 دقيقة');
    expect(email.html).toContain('<html lang="ar" dir="rtl">');
    expect(email.html).toContain(`href="${LINK}"`);
    expect(email.html).toContain('<bdi dir="ltr">owner@agency.dz</bdi>');
  });

  it('the link email, in French', () => {
    const email = resetLinkEmail({ email: 'owner@agency.dz', name: 'Samir', language: 'fr' }, LINK);
    expect(email.subject).toBe('Réinitialisation du mot de passe – Plateforme Elnouzalaa');
    expect(email.text).toContain('Bonjour Samir,');
    expect(email.text).toContain('dans les 30\u00a0minutes');
    expect(email.html).toContain('<html lang="fr" dir="ltr">');
  });

  it('names cannot add markup to the HTML', () => {
    const email = resetLinkEmail({ email: 'a@b.dz', name: '<img src=x onerror=alert(1)>', language: 'ar' }, LINK);
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&#60;img src=x onerror=alert(1)&#62;');
  });

  it('the notice gives the day and time in Algeria', () => {
    const at = new Date('2026-12-22T08:30:00Z');
    const ar = passwordChangedEmail({ email: 'a@b.dz', name: 'سمير', language: 'ar' }, at);
    expect(ar.text).toContain('يوم 2026-12-22 على الساعة 09:30');
    expect(ar.html).toContain('<bdi dir="ltr">09:30</bdi>');
    const fr = passwordChangedEmail({ email: 'a@b.dz', name: 'Samir', language: 'fr' }, at);
    expect(fr.subject).toBe('Mot de passe changé – Plateforme Elnouzalaa');
    expect(fr.text).toContain('le 2026-12-22 à 09:30 (heure d’Alger)');
  });
});
