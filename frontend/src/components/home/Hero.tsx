"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { useTranslation } from "@/store/language-store";
import { useSiteImages } from "@/lib/use-site-images";
import { cn } from "@/lib/utils";

/** Banner images come from Admin → Website images → Home page banner. Several rotate. */
export function Hero() {
  const { t } = useTranslation();
  const { data: heroImages, isLoading } = useSiteImages("HERO");
  const images = heroImages ?? [];
  const [index, setIndex] = useState(0);
  const current = images.length ? images[index % images.length] : undefined;

  useEffect(() => {
    if (images.length < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % images.length), 5000);
    return () => clearInterval(id);
  }, [images.length]);

  return (
    <section id="top" className="scroll-mt-32 bg-primary text-white">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-10 px-4 pt-12 pb-[116px] sm:px-6 sm:pt-14">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex min-w-0 flex-[1_1_420px] flex-col gap-4"
        >
          <span className="self-start rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">{t.hero.badge}</span>
          <h1 className="m-0 text-[32px] leading-tight font-extrabold sm:text-[46px]">
            {t.hero.titleLine1}
            <br />
            {t.hero.titleLine2}
          </h1>
          <p className="m-0 max-w-[520px] text-[17px] leading-relaxed text-on-primary sm:text-[19px]">{t.hero.description}</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className={
            current || isLoading
              ? "relative h-[240px] min-w-0 flex-[1_1_380px] overflow-hidden rounded-[18px] bg-white/10 shadow-[0_18px_40px_rgba(0,0,0,0.25)] sm:h-[320px]"
              : "flex h-[240px] min-w-0 flex-[1_1_380px] items-center justify-center rounded-[18px] border-2 border-dashed border-white/45 p-5 text-center text-base text-on-primary sm:h-[320px]"
          }
        >
          {images.map((img, i) => (
            <Image
              key={img.id}
              src={img.url}
              alt={img.title}
              fill
              priority={i === 0}
              sizes="(min-width: 1024px) 560px, 100vw"
              className={cn("object-cover transition-opacity duration-700", i === index % images.length ? "opacity-100" : "opacity-0")}
            />
          ))}
          {current?.caption && (
            <span className="absolute right-3 bottom-3 left-3 rounded-lg bg-black/45 px-3 py-1.5 text-sm font-semibold backdrop-blur-sm">
              {current.caption}
            </span>
          )}
          {images.length > 1 && (
            <div className="absolute top-3 right-3 flex gap-1.5">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  aria-label={`${i + 1} / ${images.length}`}
                  onClick={() => setIndex(i)}
                  className={cn("size-2.5 cursor-pointer rounded-full", i === index % images.length ? "bg-white" : "bg-white/50")}
                />
              ))}
            </div>
          )}
          {!current && !isLoading && (
            <>
              {t.hero.photoPlaceholder}
              <br />
              1200 × 800 px
            </>
          )}
        </motion.div>
      </div>
    </section>
  );
}
