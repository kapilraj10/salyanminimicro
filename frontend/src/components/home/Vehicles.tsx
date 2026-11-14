"use client";

import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { Bus } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { get } from "@/lib/api";
import { localizeDigits } from "@/lib/format";

type PublicVehicle = {
  id: string;
  plateNumber: string;
  name: string | null;
  type: string;
  seatCapacity: number;
  isAC: boolean;
  fuelType: string;
  imageUrl: string | null;
};

/** Real fleet from the API; photos are uploaded per vehicle in Admin → Vehicles. */
export function Vehicles() {
  const { t, language } = useTranslation();
  const { data: vehicles, isLoading } = useQuery({
    queryKey: ["public-vehicles"],
    queryFn: () => get<PublicVehicle[]>("/vehicles/public"),
    staleTime: 5 * 60_000,
  });

  const cards = vehicles?.length
    ? vehicles.slice(0, 6).map((v) => ({
        key: v.id,
        name: v.name || t.vehicles.types[v.type] || v.type,
        sub: v.plateNumber,
        image: v.imageUrl,
        tags: [
          t.vehicles.seatsCount(localizeDigits(v.seatCapacity, language)),
          v.isAC ? t.vehicles.ac : t.vehicles.nonAc,
          ...(v.fuelType === "EV" ? [t.vehicles.ev] : []),
        ],
      }))
    : isLoading
      ? []
      : t.vehicles.items.map((v) => ({ key: v.name, name: v.name, sub: null, image: null, tags: v.tags }));

  return (
    <section id="vehicles" className="mx-auto flex max-w-[1200px] scroll-mt-32 flex-col gap-6 px-4 py-14 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="m-0 text-[28px] font-extrabold text-heading sm:text-[32px]">{t.vehicles.title}</h2>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-[18px]">
        {isLoading &&
          [0, 1, 2].map((i) => <div key={i} className="h-[290px] animate-pulse rounded-2xl border border-line bg-white" />)}
        {cards.map((v) => (
          <div key={v.key} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition-shadow hover:shadow-md">
            <div className="relative flex h-[190px] items-center justify-center overflow-hidden bg-photo text-subtle">
              {v.image ? (
                <Image
                  src={v.image}
                  alt={v.name}
                  fill
                  sizes="(min-width: 1024px) 380px, 100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <Bus className="size-14 opacity-40" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-2.5 p-[18px]">
              <div>
                <h3 className="m-0 text-xl font-bold">{v.name}</h3>
                {v.sub && <p className="m-0 text-sm text-subtle">{v.sub}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {v.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-tint px-2.5 py-0.5 text-sm font-semibold text-primary">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
