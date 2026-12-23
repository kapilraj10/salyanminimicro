"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Clock3, Route as Road } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/store/language-store";
import { get, type Route } from "@/lib/api";
import { localizeDigits } from "@/lib/format";
import { placeLabel } from "@/lib/places";
import { nepalDay } from "@/lib/travel-date";
import { Call } from "@/components/shared/TravelShell";

export function PopularRoutes() {
  const { t, language } = useTranslation();
  const { data: routes, isLoading, isError, refetch } = useQuery({ queryKey: ["routes"], queryFn: () => get<Route[]>("/routes") });
  const n = (v: number) => localizeDigits(v, language);
  const ne = language==="ne";
  const rail = useRef<HTMLDivElement>(null);
  if (!isLoading && !isError && !routes?.length) return null;
  return <section id="routes" className="travel-section travel-width">
    <div className="travel-split">
      <h2>{t.routes.title}</h2>
      {routes && routes.length>1 && <div className="travel-row">
        {[-1,1].map(dir=><button type="button" key={dir} className="travel-arrow"
          aria-label={dir===1?(ne?"अर्को रुट":"Next route"):(ne?"अघिल्लो रुट":"Previous route")}
          onClick={()=>{
            const list=rail.current;
            if (!list) return;
            const step=(list.firstElementChild?.clientWidth ?? 0)+18;
            list.scrollBy({left:dir*step});
          }}>{dir===1?<ChevronRight/>:<ChevronLeft/>}</button>)}
      </div>}
    </div>
    {isError && <p role="alert">{t.common.error} <button onClick={()=>refetch()}>{ne?"फेरि प्रयास":"Retry"}</button></p>}
    <div ref={rail} className="travel-rail">
      {isLoading && [1,2,3].map(i=><div className="travel-card min-h-44" key={i} aria-label={t.common.loading}/>)}
      {routes?.map(r=>{
        const h = Math.floor(r.durationMinutes/60), m = r.durationMinutes%60;
        return <article className="travel-card travel-route" key={r.id}>
          <h3 className="travel-row">{placeLabel(r.origin,t,true)} <ArrowRight/> {placeLabel(r.destination,t,true)}</h3>
          <p className="travel-row"><Clock3/>{h>0 && n(h)+(ne?" घण्टा":" hr")} {m>0 && n(m)+(ne?" मिनेट":" min")}
            {r.distanceKm && <><Road/>{n(r.distanceKm)} {ne?"कि.मि.":"km"}</>}</p>
          <div className="travel-split">
            <div>{!ne && "From "}<strong>{t.common.rs} {n(r.baseFare)}</strong>{ne && " देखि"}</div>
            {r._count?.trips===0 ? <Call label={ne?"फोन गर्नुहोस्":"Call to ask"}/> :
              <Link href={"/search?"+new URLSearchParams({from:r.origin,to:r.destination,date:nepalDay()})}>{t.routes.viewSeats}<ArrowRight/></Link>}
          </div>
        </article>;
      })}
    </div>
  </section>;
}
