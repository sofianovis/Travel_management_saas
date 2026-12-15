"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Loader2, Lock, Mail, User } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { api, errorMessage, type SessionResponse } from "@/lib/api";
import { cleanSubdomain, registerSchema } from "@/lib/forms/auth";
import { startSession } from "@/lib/session";

export default function RegisterPage() {
  const router = useRouter();
  // The API's refusal (subdomain or email taken, ...).
  const [serverError, setServerError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { agencyName: "", subdomain: "", adminName: "", email: "", password: "" },
    mode: "onTouched",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(undefined);
    try {
      const session = await api.post<SessionResponse>("/auth/register", values, {
        fallback: "حدث خطأ أثناء التسجيل",
      });
      startSession(session);
      router.replace("/");
    } catch (err) {
      setServerError(errorMessage(err, "حدث خطأ أثناء التسجيل"));
    }
  });

  const submitting = form.formState.isSubmitting;

  return (
    <AuthCard
      wide
      title="انضم إلى النزلاء"
      subtitle="أنشئ حساب وكالتك مجاناً وابدأ في تنظيم أعمالك"
      footer={
        <span className="text-muted-foreground">
          لديك حساب بالفعل؟{" "}
          <Link href="/login" className="font-bold text-primary hover:underline">
            تسجيل الدخول
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={serverError} />
          <TextField
            control={form.control}
            name="agencyName"
            label="اسم الوكالة"
            icon={Building2}
            autoComplete="organization"
            placeholder="وكالة السفر والسياحة..."
          />
          <TextField
            control={form.control}
            name="subdomain"
            label="النطاق الفرعي (رابط منصتك)"
            placeholder="agency-name"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            normalize={cleanSubdomain}
            description="أحرف لاتينية صغيرة وأرقام وشرطة (-)، من 3 إلى 63 حرفاً."
            addon={
              <span dir="ltr" className="flex items-center rounded-lg border bg-muted px-3 text-sm text-muted-foreground">
                .elnouzalaa.com
              </span>
            }
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              control={form.control}
              name="adminName"
              label="اسم المدير"
              icon={User}
              autoComplete="name"
              placeholder="الاسم الكامل"
            />
            <TextField
              control={form.control}
              name="email"
              label="البريد الإلكتروني"
              icon={Mail}
              type="email"
              autoComplete="email"
              placeholder="admin@agency.com"
              dir="ltr"
            />
          </div>
          <TextField
            control={form.control}
            name="password"
            label="كلمة المرور"
            icon={Lock}
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            dir="ltr"
            description="8 أحرف على الأقل."
          />
          <Button type="submit" size="lg" disabled={submitting} className="w-full font-bold">
            {submitting && <Loader2 className="animate-spin" aria-hidden />}
            {submitting ? "جاري إنشاء الحساب..." : "إنشاء الحساب وبدء العمل"}
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}
