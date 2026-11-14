"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { useSiteImages } from "@/lib/use-site-images";
import { cn } from "@/lib/utils";

export function Gallery() {
  const { t } = useTranslation();
  const { data: images } = useSiteImages("GALLERY");
  const [open, setOpen] = useState<number | null>(null);
  const count = images?.length ?? 0;

  // Keyboard controls for the lightbox.
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % count));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + count) % count));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, count]);

  // Hidden until the admin uploads gallery photos.
  if (!images?.length) return null;
  const current = open !== null ? images[open] : null;

  return (
    <section id="gallery" className="mx-auto flex max-w-[1200px] scroll-mt-32 flex-col gap-6 px-4 py-14 sm:px-6">
      <div>
        <h2 className="m-0 text-[28px] font-extrabold text-heading sm:text-[32px]">{t.gallery.title}</h2>
        <p className="mt-1 mb-0 text-[17px] text-subtle">{t.gallery.subtitle}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            onClick={() => setOpen(i)}
            className={cn(
              "group relative cursor-pointer overflow-hidden rounded-xl bg-photo",
              // Make the first photo a large feature tile.
              // Feature tile stays square so it keeps its height even when it is the only photo.
              i === 0 ? "col-span-2 row-span-2 aspect-square" : "aspect-square",
            )}
          >
            <Image
              src={img.url}
              alt={img.title}
              fill
              sizes={i === 0 ? "(min-width: 1024px) 600px, 100vw" : "(min-width: 1024px) 300px, 50vw"}
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-3 pt-8 pb-2 text-left text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              {img.title}
            </span>
          </button>
        ))}
      </div>

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={current.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setOpen(null)}
        >
          <button
            type="button"
            onClick={() => setOpen(null)}
            aria-label={t.gallery.close}
            className="absolute top-4 right-4 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="size-6" />
          </button>
          {count > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous"
                onClick={(e) => { e.stopPropagation(); setOpen((open! - 1 + count) % count); }}
                className="absolute left-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                aria-label="Next"
                onClick={(e) => { e.stopPropagation(); setOpen((open! + 1) % count); }}
                className="absolute right-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
          <figure className="m-0 flex max-h-full w-full max-w-[1000px] flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="relative h-[70vh] w-full">
              <Image src={current.url} alt={current.title} fill sizes="1000px" className="object-contain" />
            </div>
            <figcaption className="text-center text-white">
              <span className="font-bold">{current.title}</span>
              {current.caption && <span className="block text-sm text-white/75">{current.caption}</span>}
            </figcaption>
          </figure>
        </div>
      )}
    </section>
  );
}
