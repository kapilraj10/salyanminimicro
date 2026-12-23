"use client";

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
  const [failed,setFailed] = useState<string[]>([]);
  const { data: vehicles } = useQuery({
    queryKey: ["public-vehicles"],
    queryFn: () => get<PublicVehicle[]>("/vehicles/public"),
    staleTime: 5 * 60_000,
  });

  if (!vehicles?.length) return null;
  return <section id="vehicles" className="travel-width travel-section">
    <h2>{t.vehicles.title}</h2>
    <div className="travel-rail">
      {vehicles.map(v=><article className="travel-card overflow-hidden" key={v.id}>
        {v.imageUrl && !failed.includes(v.id) && <Image src={v.imageUrl} alt={v.name || v.type} width={400} height={220}
          className="w-full h-48 object-cover" loading="lazy" onError={()=>setFailed(old=>[...old,v.id])}/>}
        <div className="p-5">
          <h3>{v.name || t.vehicles.types[v.type] || v.type}</h3>
          <p className="text-subtle">{v.plateNumber}</p>
          <p className="mt-3 font-semibold">{t.vehicles.seatsCount(localizeDigits(v.seatCapacity,language))} · {v.isAC?t.vehicles.ac:t.vehicles.nonAc}
            {v.fuelType==="EV" && " · "+t.vehicles.ev}</p>
        </div>
      </article>)}
    </div>
  </section>;
}
