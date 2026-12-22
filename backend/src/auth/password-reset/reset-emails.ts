import { inLanguage, say, type Language } from '../../common/i18n/language.js';
import type { Email } from '../../mail/mail.service.js';

/** How long a reset link works. */
export const LINK_MINUTES = 30;

/** Who receives the email, and in which language (the account's own). */
export interface Recipient {
  email: string;
  name: string;
  language: Language;
}

/** "Forgot password": the link to choose a new one. */
export function resetLinkEmail(to: Recipient, link: string): Email {
  return inLanguage(to.language, () =>
    compose(to, say('إعادة تعيين كلمة المرور – منصة النزلاء', 'Réinitialisation du mot de passe – Plateforme Elnouzalaa'), [
      say(`مرحباً ${to.name}،`, `Bonjour ${to.name},`),
      say(
        `طُلب تغيير كلمة المرور لحسابك ${to.email} على منصة النزلاء.`,
        `Un changement du mot de passe de votre compte ${to.email} sur la plateforme Elnouzalaa a été demandé.`,
      ),
      say(
        `لاختيار كلمة مرور جديدة، افتح هذا الرابط خلال ${LINK_MINUTES} دقيقة. يعمل مرة واحدة فقط.`,
        `Pour choisir un nouveau mot de passe, ouvrez ce lien dans les ${LINK_MINUTES} minutes. Il ne fonctionne qu’une fois.`,
      ),
      { link, label: say('اختيار كلمة مرور جديدة', 'Choisir un nouveau mot de passe') },
      say(
        'إن لم تطلب ذلك، تجاهل هذه الرسالة: كلمة مرورك لا تتغير.',
        'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe ne change pas.',
      ),
    ]),
  );
}

/** After a reset by email: tells the real owner, in case someone else got into the mailbox. */
export function passwordChangedEmail(to: Recipient, at: Date): Email {
  const day = algiersDay.format(at);
  const time = algiersTime.format(at);
  return inLanguage(to.language, () =>
    compose(
      to,
      say('تم تغيير كلمة المرور – منصة النزلاء', 'Mot de passe changé – Plateforme Elnouzalaa'),
      [
        say(`مرحباً ${to.name}،`, `Bonjour ${to.name},`),
        say(
          `تم تغيير كلمة مرور حسابك ${to.email} على منصة النزلاء يوم ${day} على الساعة ${time} (بتوقيت الجزائر)، وخرج الحساب من كل الأجهزة.`,
          `Le mot de passe de votre compte ${to.email} sur la plateforme Elnouzalaa a été changé le ${day} à ${time} (heure d’Alger), et le compte a été déconnecté de tous les appareils.`,
        ),
        say(
          'إن لم تقم بذلك، اتصل فوراً بمدير وكالتك أو بالدعم الفني: قد يكون أحدهم دخل بريدك الإلكتروني.',
          'Si ce n’est pas vous, contactez tout de suite l’administrateur de votre agence ou l’assistance : quelqu’un a peut-être accès à votre messagerie.',
        ),
      ],
      [day, time],
    ),
  );
}

// Day and time in Algeria, written as everywhere else on the platform.
const algiersDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit' });
const algiersTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' });

type Block = string | { link: string; label: string };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * The same message as plain text and as simple HTML (inline styles only,
 * as email programs require). `ltr`: values that read left to right (the
 * address, dates) kept whole inside Arabic sentences.
 */
function compose(to: Recipient, subject: string, blocks: Block[], ltr: string[] = []): Email {
  const footer = say('رسالة آلية، لا ترد عليها.', 'Message automatique, n’y répondez pas.');
  const text = [...blocks.map((block) => (typeof block === 'string' ? block : block.link)), '--', footer].join('\n\n');

  const isolated = (paragraph: string) =>
    [to.email, ...ltr].reduce((html, value) => html.split(escapeHtml(value)).join(`<bdi dir="ltr">${escapeHtml(value)}</bdi>`), escapeHtml(paragraph));
  const body = blocks
    .map((block) =>
      typeof block === 'string'
        ? `<p style="margin:0 0 16px">${isolated(block)}</p>`
        : `<p style="margin:24px 0;text-align:center"><a href="${escapeHtml(block.link)}" style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:8px">${escapeHtml(block.label)}</a></p>` +
          `<p dir="ltr" style="margin:0 0 16px;font-size:12px;color:#6b7280;word-break:break-all">${escapeHtml(block.link)}</p>`,
    )
    .join('\n');
  const dir = to.language === 'ar' ? 'rtl' : 'ltr';
  const html = `<!doctype html>
<html lang="${to.language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f4f6;font-family:Tahoma,Arial,sans-serif;color:#111827">
<div dir="${dir}" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px;line-height:1.7;font-size:15px">
<p style="margin:0 0 20px;font-weight:bold;font-size:18px;color:#dc2626">${escapeHtml(say('منصة النزلاء', 'Elnouzalaa'))}</p>
${body}
<p style="margin:24px 0 0;font-size:12px;color:#6b7280">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;
  return { to: to.email, subject, text, html };
}
