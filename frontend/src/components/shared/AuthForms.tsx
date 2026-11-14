"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { errorMessage, post, type User } from "@/lib/api";
import { Field, FormError, Panel, fieldClass, primaryButton } from "./form";

type Session = { token: string; user: User };

/** Only allow same-site relative redirects. */
function useNextUrl(fallback: string) {
  const next = useSearchParams().get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Required"),
  password: z.string().min(1, "Required"),
});

export function LoginForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const nextUrl = useNextUrl("");
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const { token, user } = await post<Session>("/auth/login", values);
      setSession(token, user);
      router.push(nextUrl || (user.role === "ADMIN" ? "/admin" : "/"));
    } catch (err) {
      setServerError(errorMessage(err, t.common.error));
    }
  });

  return (
    <Panel className="mx-auto w-full max-w-[440px]">
      <h1 className="m-0 text-2xl font-extrabold text-heading">{t.auth.loginTitle}</h1>
      <p className="mt-1 mb-5 text-subtle">{t.auth.loginSubtitle}</p>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label={t.auth.identifier} htmlFor="identifier" error={formState.errors.identifier?.message}>
          <input id="identifier" autoComplete="username" inputMode="tel" className={fieldClass} {...register("identifier")} />
        </Field>
        <Field label={t.auth.password} htmlFor="password" error={formState.errors.password?.message}>
          <input id="password" type="password" autoComplete="current-password" className={fieldClass} {...register("password")} />
        </Field>
        <FormError message={serverError} />
        <button type="submit" disabled={formState.isSubmitting} className={primaryButton}>
          {formState.isSubmitting ? t.common.loading : t.auth.loginButton}
        </button>
      </form>
      <p className="mt-5 mb-0 text-center text-subtle">
        {t.auth.noAccount}{" "}
        <Link href={nextUrl ? `/register?next=${encodeURIComponent(nextUrl)}` : "/register"} className="font-bold">
          {t.auth.registerLink}
        </Link>
      </p>
    </Panel>
  );
}

export function RegisterForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const nextUrl = useNextUrl("/");
  const [serverError, setServerError] = useState<string | null>(null);

  const schema = z
    .object({
      name: z.string().trim().min(2, "Required"),
      phone: z.string().trim().regex(/^9\d{9}$/, "10-digit mobile number"),
      email: z.union([z.literal(""), z.email("Invalid email")]),
      password: z.string().min(6, "Min 6 characters"),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: t.auth.passwordMismatch });

  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: "", email: "", password: "", confirm: "" },
  });
  const e = formState.errors;

  const onSubmit = handleSubmit(async ({ name, phone, email, password }) => {
    setServerError(null);
    try {
      const { token, user } = await post<Session>("/auth/register", { name, phone, email, password });
      setSession(token, user);
      router.push(nextUrl);
    } catch (err) {
      setServerError(errorMessage(err, t.common.error));
    }
  });

  return (
    <Panel className="mx-auto w-full max-w-[480px]">
      <h1 className="m-0 text-2xl font-extrabold text-heading">{t.auth.registerTitle}</h1>
      <p className="mt-1 mb-5 text-subtle">{t.auth.registerSubtitle}</p>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label={t.auth.name} htmlFor="name" error={e.name?.message}>
          <input id="name" autoComplete="name" className={fieldClass} aria-invalid={!!e.name} {...register("name")} />
        </Field>
        <Field label={t.auth.phone} htmlFor="phone" error={e.phone?.message}>
          <input id="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98XXXXXXXX" className={fieldClass} aria-invalid={!!e.phone} {...register("phone")} />
        </Field>
        <Field label={t.auth.email} htmlFor="email" error={e.email?.message}>
          <input id="email" type="email" autoComplete="email" className={fieldClass} aria-invalid={!!e.email} {...register("email")} />
        </Field>
        <Field label={t.auth.password} htmlFor="password" error={e.password?.message}>
          <input id="password" type="password" autoComplete="new-password" className={fieldClass} aria-invalid={!!e.password} {...register("password")} />
        </Field>
        <Field label={t.auth.confirmPassword} htmlFor="confirm" error={e.confirm?.message}>
          <input id="confirm" type="password" autoComplete="new-password" className={fieldClass} aria-invalid={!!e.confirm} {...register("confirm")} />
        </Field>
        <FormError message={serverError} />
        <button type="submit" disabled={formState.isSubmitting} className={primaryButton}>
          {formState.isSubmitting ? t.common.loading : t.auth.registerButton}
        </button>
      </form>
      <p className="mt-5 mb-0 text-center text-subtle">
        {t.auth.haveAccount}{" "}
        <Link href="/login" className="font-bold">{t.auth.loginLink}</Link>
      </p>
    </Panel>
  );
}
