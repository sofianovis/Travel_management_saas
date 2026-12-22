/** The home page. */
export default {
  subtitle: "نظرة عامة على أداء وكالتك.",
  ownMoney: "المقبوضات والمخطط وآخر الحركات تعرض ما سجلته أنت فقط.",
  period: "الفترة",
  periods: {
    all: "الكل",
    month: "هذا الشهر",
    week: "هذا الأسبوع",
    today: "اليوم",
  },
  newPayment: "دفعة مالية",
  collected: "المقبوضات ({period})",
  debts: "الديون المستحقة (الكل)",
  customers: "العملاء ({period})",
  pilgrims: "المعتمرون ({period})",
  loadFailed: "تعذر تحميل البيانات.",
  chart: {
    title: "المقبوضات في آخر 7 أيام",
    empty: "لا توجد بيانات.",
  },
  target: {
    label: "هدف المبيعات",
    title: "هدف المبيعات (هذا الشهر)",
    percent: "النسبة المحققة: ",
    reached: "المحقق: <b>{amount}</b>",
    goal: "الهدف: {amount}",
  },
  tasks: {
    title: "مهام سريعة",
    empty: "لا توجد مهام. أضف أول مهمة.",
    placeholder: "أضف مهمة...",
    label: "مهمة جديدة",
    add: "إضافة المهمة",
    remove: "حذف المهمة: {text}",
  },
  departures: {
    title: "الرحلات القادمة",
    empty: "لا توجد رحلات مبرمجة قريباً.",
    seats: "{booked, number} من {capacity, number} مقعد",
  },
  topDebts: {
    title: "أبرز الديون المستحقة",
    empty: "لا توجد ديون مستحقة.",
    more: "متابعة الديون",
  },
  topCustomers: {
    title: "أكثر العملاء دفعاً",
    empty: "لا توجد مدفوعات بعد.",
  },
  recent: {
    title: "آخر الحركات المالية",
    empty: "لا توجد حركات مسجلة بعد.",
    income: "استلام دفعة",
    expense: "تسجيل مصروف",
    more: "كل الحركات المالية",
  },
  expiry: {
    licence: {
      soon: "تنتهي رخصة الوكالة في <day>{date}</day>، بعد {days, plural, zero {# يوم} one {يوم واحد} two {يومين} few {# أيام} many {# يومًا} other {# يوم}}.",
      today: "تنتهي رخصة الوكالة اليوم (<day>{date}</day>).",
      ended: "انتهت رخصة الوكالة في <day>{date}</day>.",
    },
    insurance: {
      soon: "ينتهي تأمين الوكالة في <day>{date}</day>، بعد {days, plural, zero {# يوم} one {يوم واحد} two {يومين} few {# أيام} many {# يومًا} other {# يوم}}.",
      today: "ينتهي تأمين الوكالة اليوم (<day>{date}</day>).",
      ended: "انتهى تأمين الوكالة في <day>{date}</day>.",
    },
    help: "بعد التجديد، أدخل التاريخ الجديد في الإعدادات لتختفي هذه الرسالة.",
    action: "تحديث التاريخ",
  },
} as const;
