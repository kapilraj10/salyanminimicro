import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { RegisterForm } from "@/components/shared/AuthForms";

export const metadata = { title: "Register — Salyan Mini Micro" };

export default function RegisterPage() {
  return (
    <PageShell>
      <Suspense>
        <RegisterForm />
      </Suspense>
    </PageShell>
  );
}
