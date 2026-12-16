/** The app's name and texts used on more than one page. */
export default {
  appName: "النزلاء",
  defaultTitle: "منصة النزلاء - لوحة تحكم وكالة السفر",
  description: "نظام إدارة وكالات السفر والسياحة - Elnouzalaa SaaS",
  /** Browser tab titles that are not also a menu entry. */
  titles: { package: "برنامج عمرة", lookups: "البيانات المرجعية", login: "تسجيل الدخول", register: "تسجيل وكالة جديدة" },
  money: "{amount} دج",
  errors: {
    failed: "تعذر تنفيذ العملية",
    unreachable: "تعذر الاتصال بالخادم. تحقق من الاتصال ثم أعد المحاولة.",
    loading: "تعذر تحميل البيانات",
  },
  pagination: {
    label: "التنقل بين الصفحات",
    range: "عرض <b>{first}</b>–<b>{last}</b> من <b>{total}</b>",
    previous: "الصفحة السابقة",
    next: "الصفحة التالية",
    page: "الصفحة {page}",
  },
} as const;
