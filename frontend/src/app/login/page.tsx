import { Suspense } from "react";
import { PageShell } from "@/components/shared/PageShell";
import { LoginForm } from "@/components/shared/AuthForms";

export const metadata = { title: "Login — Salyan Mini Micro" };

export default function LoginPage() {
  return (
    <PageShell>
      <Suspense>
        <LoginForm />
      </Suspense>
    </PageShell>
  );
}
