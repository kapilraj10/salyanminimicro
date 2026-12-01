"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/store/language-store";
import { errorMessage, get } from "@/lib/api";

type PublicPolicySettings = {
  policies: {
    terms: string;
    privacy: string;
  };
};

export function PolicySections() {
  const { t } = useTranslation();
  const { data, isLoading, error } = useQuery({
    queryKey: ["public-settings"],
    queryFn: () => get<PublicPolicySettings>("/settings"),
  });

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-6">
      <PolicySection
        id="terms"
        title={t.footer.terms}
        content={data?.policies.terms}
        isLoading={isLoading}
        error={error}
      />
      <PolicySection
        id="privacy"
        title={t.footer.privacy}
        content={data?.policies.privacy}
        isLoading={isLoading}
        error={error}
      />
    </div>
  );
}

function PolicySection({
  id,
  title,
  content,
  isLoading,
  error,
}: {
  id: string;
  title: string;
  content?: string;
  isLoading: boolean;
  error: Error | null;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-32 rounded-2xl border border-line bg-white p-6 sm:p-8"
    >
      <h2 id={`${id}-heading`} className="m-0 text-2xl font-extrabold text-heading">
        {title}
      </h2>
      {isLoading ? (
        <p className="mb-0 text-base text-subtle">Loading policy…</p>
      ) : error ? (
        <p className="mb-0 text-base text-destructive" role="alert">
          {errorMessage(error, "Unable to load this policy. Please try again later.")}
        </p>
      ) : content?.trim() ? (
        <p className="mb-0 whitespace-pre-wrap text-base leading-relaxed text-body">{content}</p>
      ) : (
        <p className="mb-0 text-base text-subtle">This policy has not been published yet.</p>
      )}
    </section>
  );
}
