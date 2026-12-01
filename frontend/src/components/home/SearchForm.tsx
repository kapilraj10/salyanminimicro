"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { addDays, format } from "date-fns";
import { ArrowLeftRight, Search } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { PLACE_KEYS } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";
import { get } from "@/lib/api";
import { placeLabel } from "@/lib/places";

const searchSchema = z
  .object({
    from: z.string().min(1),
    to: z.string().min(1),
    date: z.string().min(1, "date"),
  })
  .refine((v) => v.from !== v.to, { path: ["to"], message: "same" });

type SearchValues = z.infer<typeof searchSchema>;

const fieldClass =
  "h-[54px] w-full rounded-xl border border-field bg-white px-3.5 text-lg font-semibold text-ink focus:border-primary focus:outline-2 focus:outline-primary/30";
const labelClass = "text-base font-semibold text-subtle";

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

export function SearchForm() {
  const { t } = useTranslation();
  const router = useRouter();
  // Places come from the admin-managed routes; fall back to the built-in list.
  const { data: apiPlaces } = useQuery({ queryKey: ["places"], queryFn: () => get<string[]>("/routes/places") });
  const places: string[] = apiPlaces?.length ? apiPlaces : [...PLACE_KEYS];
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<SearchValues>({
    resolver: zodResolver(searchSchema),
    defaultValues: { from: "salyan", to: "nepalgunj", date: "" },
  });

  // Dates depend on the visitor's clock, so compute them after mount
  // (not during prerender).
  const [quickDates, setQuickDates] = useState<string[]>([]);
  useEffect(() => {
    const now = new Date();
    const dates = [0, 1, 2].map((offset) => ymd(addDays(now, offset)));
    setQuickDates(dates);
    if (!getValues("date")) setValue("date", dates[0]);
  }, [getValues, setValue]);

  const selectedDate = watch("date");

  const swap = () => {
    const { from, to } = getValues();
    setValue("from", to);
    setValue("to", from, { shouldValidate: true });
  };

  const pickDay = (offset: number) =>
    setValue("date", ymd(addDays(new Date(), offset)), { shouldValidate: true });


  const onSubmit = (values: SearchValues) => {
    router.push(`/search?${new URLSearchParams(values).toString()}`);
  };

  const quickPicks = [
    { label: t.search.today, offset: 0 },
    { label: t.search.tomorrow, offset: 1 },
    { label: t.search.dayAfter, offset: 2 },
  ];

  return (
    <div id="search" className="mx-auto -mt-[84px] max-w-[1200px] scroll-mt-40 px-4 sm:px-6">
      <form
        aria-label={t.search.label}
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-wrap items-end gap-3.5 rounded-[18px] bg-white p-5 shadow-[0_12px_32px_rgba(10,40,50,0.14)] sm:p-6"
      >
        <div className="flex flex-[1_1_200px] flex-col gap-1.5">
          <label htmlFor="from" className={labelClass}>{t.search.from}</label>
          <select id="from" {...register("from")} className={fieldClass}>
            {places.map((p) => (
              <option key={p} value={p}>{placeLabel(p, t)}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={swap}
          aria-label={t.search.swap}
          className="flex h-[54px] w-12 cursor-pointer items-center justify-center rounded-xl border border-field bg-surface text-primary hover:bg-tint"
        >
          <ArrowLeftRight className="size-[22px]" aria-hidden="true" />
        </button>

        <div className="flex flex-[1_1_200px] flex-col gap-1.5">
          <label htmlFor="to" className={labelClass}>{t.search.to}</label>
          <select
            id="to"
            {...register("to")}
            aria-invalid={!!errors.to}
            className={cn(fieldClass, errors.to && "border-destructive")}
          >
            {places.map((p) => (
              <option key={p} value={p}>{placeLabel(p, t)}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-[1_1_200px] flex-col gap-1.5">
          <label htmlFor="date" className={labelClass}>{t.search.date}</label>
          <input
            id="date"
            type="date"
            {...register("date")}
            aria-invalid={!!errors.date}
            className={cn(fieldClass, errors.date && "border-destructive")}
          />
        </div>

        <button
          type="submit"
          className="flex h-[54px] flex-[1_1_180px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary text-[19px] font-bold text-white hover:bg-primary-dark"
        >
          <Search className="size-5" strokeWidth={2.4} aria-hidden="true" />
          {t.search.submit}
        </button>

        <div className="flex flex-[1_1_100%] flex-wrap items-center gap-2 text-base text-subtle">
          <span>{t.search.quickPick}</span>
          {quickPicks.map((q) => {
            const active = !!selectedDate && selectedDate === quickDates[q.offset];
            return (
              <button
                key={q.offset}
                type="button"
                onClick={() => pickDay(q.offset)}
                aria-pressed={active}
                className={cn(
                  "h-10 cursor-pointer rounded-full border px-3.5 text-base font-semibold",
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-field bg-white text-body hover:bg-surface",
                )}
              >
                {q.label}
              </button>
            );
          })}
        </div>

        {(errors.to || errors.date) && (
          <p role="alert" className="m-0 flex-[1_1_100%] text-base font-semibold text-destructive">
            {errors.to ? t.search.samePlaceError : t.search.dateError}
          </p>
        )}
      </form>
    </div>
  );
}
