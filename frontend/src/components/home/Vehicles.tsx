"use client";

import { Bus } from "lucide-react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
  const [failed, setFailed] = useState<string[]>([]);
  const {
    data: vehicles,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["public-vehicles"],
    queryFn: () => get<PublicVehicle[]>("/vehicles/public"),
    staleTime: 5 * 60_000,
  });

  return (
    <section id="vehicles" className="travel-width travel-section">
      <h2>{t.vehicles.title}</h2>
      {isLoading ? (
        <p role="status">{t.common.loading}</p>
      ) : isError ? (
        <div role="alert">
          {t.common.error}{" "}
          <button onClick={() => refetch()}>{t.search.retry}</button>
        </div>
      ) : !vehicles?.length ? (
        <p>{t.search.emptyFleet}</p>
      ) : (
        <div className="fleet">
          {vehicles.map((v) => (
            <article key={v.id}>
              <div>
                {v.imageUrl && !failed.includes(v.id) ? (
                  <Image
                    src={v.imageUrl}
                    alt={v.name || v.type}
                    width={480}
                    height={360}
                    sizes="(max-width: 600px) 45vw, 220px"
                    onError={() => setFailed((old) => [...old, v.id])}
                  />
                ) : (
                  <Bus aria-hidden size={44} />
                )}
              </div>
              <h3>{v.name || t.vehicles.types[v.type] || v.type}</h3>
              <p>
                {t.vehicles.seatsCount(
                  localizeDigits(v.seatCapacity, language),
                )}{" "}
                · {v.isAC ? t.vehicles.ac : t.vehicles.nonAc}
                {v.fuelType === "EV" && " · " + t.vehicles.ev}
              </p>
              <p>{v.plateNumber}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
