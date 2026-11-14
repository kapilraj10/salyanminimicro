"use client";

import { useQuery } from "@tanstack/react-query";
import { get, type ImagePlacement, type SiteImage } from "@/lib/api";

/** Active website images for one placement (managed in Admin → Images). */
export function useSiteImages(placement: ImagePlacement) {
  return useQuery({
    queryKey: ["site-images", placement],
    queryFn: () => get<SiteImage[]>("/images", { placement }),
    staleTime: 5 * 60_000,
  });
}
