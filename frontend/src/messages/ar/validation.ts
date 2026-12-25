/** Messages under form fields (lib/forms/fields.ts). `label` is the field's name. */
export default {
  required: "{label} مطلوب",
  lengthBetween: "{label} يجب أن يكون بين {min} و {max} حرفاً",
  tooLong: "النص طويل جداً (الحد الأقصى {max} حرف)",
  emailRequired: "البريد الإلكتروني مطلوب",
  emailInvalid: "البريد الإلكتروني غير صالح",
  passwordRequired: "كلمة المرور مطلوبة",
  passwordTooShort: "كلمة المرور يجب أن تتكون من {min} أحرف على الأقل",
  phoneRequired: "رقم الهاتف مطلوب",
  phoneInvalid: "رقم الهاتف غير صالح",
  dateInvalid: "التاريخ غير صالح",
  dateFuture: "هذا التاريخ لم يأتِ بعد",
  notNumber: "{label} يجب أن يكون رقماً",
  negative: "{label} لا يمكن أن يكون سالباً",
  notPositive: "{label} يجب أن يكون أكبر من صفر",
  tooLarge: "{label} كبير جداً",
  twoDecimals: "{label} يقبل رقمين بعد الفاصلة على الأكثر",
} as const;
