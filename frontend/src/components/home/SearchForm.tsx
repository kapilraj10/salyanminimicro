"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeftRight, CalendarDays, CircleDot, MapPin, Search, ChevronDown } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { PLACE_KEYS } from "@/lib/i18n/translations";
import { get } from "@/lib/api";
import { placeLabel } from "@/lib/places";
import { nepalDay, travelDate } from "@/lib/travel-date";

export function SearchForm() {
  const {t,language} = useTranslation();
  const router = useRouter();
  const {data:apiPlaces} = useQuery({queryKey:["places"],queryFn:()=>get<string[]>("/routes/places")});
  const places = apiPlaces?.length ? apiPlaces : PLACE_KEYS;
  const [pair,setPair] = useState({from:"",to:""});
  const [choice,setChoice] = useState<string>();
  // Resolve Nepal's current day on the client, including after a cached page loads.
  const {data:today} = useQuery({queryKey:["nepal-day"],queryFn:()=>nepalDay(),refetchInterval:60000});
  const date = choice ?? today ?? "";
  const city = (key:"from"|"to") => {
    const other = pair[key==="from"?"to":"from"];
    return <label className="travel-field">
      {key==="from"?<CircleDot/>:<MapPin/>}
      <span>{t.search[key]}</span>
      <select id={key} name={key} required value={pair[key]} aria-label={t.search[key]}
        onChange={e=>setPair({...pair,[key]:e.target.value})}>
        <option value="">{language==="ne"?"ठाउँ छान्नुहोस्":"Choose city"}</option>
        {places.filter(p=>p!==other).map(p=><option key={p} value={p}>{placeLabel(p,t)}</option>)}
      </select>
      <ChevronDown/>
    </label>;
  };
  return <form id="search" className="travel-width travel-card travel-search" aria-label={t.search.label}
    onSubmit={e=>{
      e.preventDefault();
      if(pair.from && pair.to && pair.from!==pair.to && date>=nepalDay())
        router.push("/search?"+new URLSearchParams({...pair,date}));
    }}>
    <div className="travel-cities">
      {city("from")}
      <button className="travel-swap" type="button" aria-label={t.search.swap}
        onClick={()=>setPair({from:pair.to,to:pair.from})}><ArrowLeftRight/></button>
      {city("to")}
    </div>
    <label className="travel-field travel-date">
      <CalendarDays/><span>{t.search.date}</span>
      <strong>{travelDate(date,language)}</strong>
      <input type="date" id="date" name="date" aria-label={t.search.date} required min={today} value={date}
        onClick={e=>{try {e.currentTarget.showPicker?.()} catch { /* Native date control remains usable. */ }}}
        onChange={e=>setChoice(e.target.value)}/>
    </label>
    <div className="travel-days">
      {[t.search.today,t.search.tomorrow,t.search.dayAfter].map((label,i)=>{
        const day = today ? nepalDay(i) : "";
        return <button key={i} type="button" disabled={!day} aria-pressed={!!day && date===day}
          onClick={()=>setChoice(day)}>{label}</button>;
      })}
    </div>
    <button type="submit" className="travel-search-submit"><Search/>{t.search.submit}</button>
  </form>;
}
