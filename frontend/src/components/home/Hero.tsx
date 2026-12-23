"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslation } from "@/store/language-store";
import { useSiteImages } from "@/lib/use-site-images";
import { SearchForm } from "./SearchForm";

export function Hero() {
  const { t, language } = useTranslation();
  const {data} = useSiteImages("HERO");
  const [failed,setFailed] = useState(false);
  const image = !failed && data?.[0]?.url;
  return <section id="top">
    <div className="travel-hero">
      <Image src={image || "/salyan-hills.webp"} fill sizes="100vw" priority alt="" onError={()=>setFailed(true)} />
      <div className="travel-width">
        <p>{t.brand.name} · {t.brand.tagline}</p>
        <h1>{language==="ne"?"घरबाटै बसको टिकट काट्नुहोस्":"Book your bus from home"}</h1>
      </div>
    </div>
    <SearchForm/>
  </section>;
}
