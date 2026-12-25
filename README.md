# Elnouzalaa SaaS Platform

هذا هو المستودع الرئيسي (Monorepo/Root Directory) لمنصة النزلاء لإدارة وكالات السفر والسياحة. تم تنظيم هذا المشروع وفقاً لأفضل الممارسات الهندسية (Software Architecture Best Practices) لضمان قابلية التوسع (Scalability) وسهولة الصيانة (Maintainability).

## 📂 هيكلية المشروع

- `/frontend` 🌐: تطبيق الويب الخاص بالوكالات (Next.js و Tailwind CSS).
- `/backend` ⚙️: الخادم البرمجي (NestJS و Prisma و PostgreSQL).
- `/infrastructure` 🏗️: تشغيل المنصة كاملة في حاويات، والنسخ الاحتياطي، ودليل النشر على الخادم.
- `/docs` 📚: سياق المشروع (`PROJECT_CONTEXT.md`) والتدقيق وخارطة الطريق.

## 💻 التطوير محلياً

1. انسخ `.env.example` إلى `.env` في الجذر وفي `backend/`، واملأ القيم.
2. شغّل قاعدة البيانات وصندوق البريد التجريبي: `docker compose up -d` (الرسائل التي يرسلها الخادم تظهر على http://localhost:8025 ولا تخرج من الجهاز)
3. الخادم: `cd backend && npm ci && npx prisma generate && npm run db:migrate && npm run start:dev` (المنفذ 4000).
4. الواجهة: `cd frontend && npm ci && npm run dev` ثم افتح http://localhost:3001

## 🚀 التشغيل الكامل والنشر

نسخة الإنتاج تعمل بأمر واحد، على الجهاز المحلي أو على VPS. انظر [infrastructure/README.md](infrastructure/README.md).
