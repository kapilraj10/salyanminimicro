"use client";

import { Armchair, Banknote, CalendarDays, ChevronDown, Headphones, MapPin, QrCode, Search, Ticket } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { useTranslation } from "@/store/language-store";
import { localizeDigits } from "@/lib/format";
import { Call } from "@/components/shared/TravelShell";

export function BookingGuide({benefits=false}:{benefits?:boolean}) {
  const {t,language} = useTranslation();
  const ne = language==="ne";
  const titles = benefits ?
    (ne ? ["आफैं सिट छान्नुहोस्","भाडा पहिल्यै हेर्नुहोस्","मोबाइलमै टिकट","फोनबाट सहयोग"] :
      ["Choose your own seat","See the fare upfront","Tickets on your phone","Help by phone"]) :
    t.steps.items.map(step=>step.title);
  const icons = benefits ? [Armchair,CalendarDays,Ticket,Headphones] : [Search,Armchair,Banknote,QrCode];
  return <section className="travel-width travel-section">
    <h2>{benefits?t.why.title:t.steps.title}</h2>
    <ol className="travel-guide travel-card">
      {titles.map((title,i)=>{
        const Icon=icons[i];
        return <li key={i}><Icon aria-hidden/><div>{!benefits && localizeDigits(i+1,language)+". "}{title}</div></li>;
      })}
    </ol>
  </section>;
}

export function HomeHelp() {
  const {t,language} = useTranslation();
  const ne = language==="ne";
  const {data} = useQuery({queryKey:["public-counters"],queryFn:()=>get<{id:string;name:string;location:string;phone?:string}[]>("/counters")});
  const questions = ne ? [
    ["टिकट रद्द गर्दा पैसा फिर्ता हुन्छ?","रद्द गर्नुअघि टिकट नम्बर दिएर काउन्टरसँग फिर्ता हुने रकम बुझ्नुहोस्।"],
    ["पैसा काटियो तर टिकट आएन भने के गर्ने?","फेरि भुक्तानी नगर्नुहोस्। मेरो टिकट हेर्नुहोस्। टिकट नभेटिए कारोबार नम्बर लिएर फोन गर्नुहोस्।"],
    ["कति सामान लैजान मिल्छ?","ठूलो वा धेरै सामान छ भने टिकट काट्नुअघि काउन्टरमा फोन गरी ठाउँ र शुल्क बुझ्नुहोस्।"],
    ["फोन हराए टिकट कसरी पाउने?","अर्को फोनबाट आफ्नो खातामा लगइन गरी मेरो टिकट खोल्नुहोस्। लगइन गर्न नसके काउन्टरमा फोन गर्नुहोस्।"]
  ] : [
    ["Can I get a refund?","Before cancelling, call the counter with your ticket number to check the refund amount."],
    ["Money deducted but no ticket?","Check My Ticket before paying again. If the ticket is missing, call with your transaction reference."],
    ["How much luggage can I bring?","For large bags or extra luggage, call before booking to confirm space and charges."],
    ["What if I lose my phone?","Log in on another phone and open My Ticket. Call the counter if you cannot sign in."]
  ];
  return <div className="travel-width travel-section">
    <h2>{t.help.faq}</h2>
    <div className="travel-card travel-faq">{questions.map(([q,a])=><details key={q}>
      <summary>{q}<ChevronDown/></summary><p>{a}</p>
    </details>)}</div>
    <section className="travel-split travel-help" id="contact">
      <div><h2>{t.help.title}</h2>{ne?"रुट, समय वा टिकटबारे हामीलाई फोन गर्नुहोस्।":"Call us about routes, times or tickets."}</div>
      <Call className="travel-button"/>
    </section>
    {data?.map(c=><article className="travel-card p-4" key={c.id}><h3>{c.name}</h3>
      <a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(c.name+", "+c.location+", Nepal")}><MapPin/>{c.location}</a>
      {c.phone && <a className="ml-4" href={"tel:"+c.phone}>{c.phone}</a>}</article>)}
  </div>;
}
