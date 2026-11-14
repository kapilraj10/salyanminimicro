"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Bus, ExternalLink, Eye, EyeOff, ImagePlus, Images, Pencil, Trash2, Upload } from "lucide-react";
import { useAdminMutation } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { del, errorMessage, get, patchForm, postForm, type ImagePlacement, type SiteImage } from "@/lib/api";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui/card";
import { Button, IconButton, buttonClass } from "@/components/admin/ui/button";
import { ActiveBadge, Badge } from "@/components/admin/ui/badge";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/admin/ui/states";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input, Select } from "@/components/admin/ui/form";
import { cn } from "@/lib/utils";

const PLACEMENTS: { value: ImagePlacement; label: string; hint: string }[] = [
  { value: "HERO", label: "Home page banner", hint: "Shown at the top of the home page. Upload several and they rotate." },
  { value: "GALLERY", label: "Gallery", hint: "Shown in the Gallery section of the home page" },
  { value: "OTHER", label: "Other", hint: "Stored, not shown automatically" },
];
/** Legacy placement: vehicle photos now live on each vehicle (Admin → Vehicles). */
const LEGACY = { value: "VEHICLE" as ImagePlacement, label: "Vehicles (old)", hint: "Vehicle photos are now set on each vehicle in Admin → Vehicles" };
const placementOptions = (current?: ImagePlacement) => (current === "VEHICLE" ? [...PLACEMENTS, LEGACY] : PLACEMENTS);
const placementLabel = (p: ImagePlacement) => [...PLACEMENTS, LEGACY].find((x) => x.value === p)?.label ?? p;

const MAX_BYTES = 5 * 1024 * 1024;
const INVALIDATE = [["admin-images"], ["site-images"]];

function usePreview(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external resource (object URL)
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [file]);
  return file ? url : null;
}

const checkFile = (f: File | null) =>
  !f ? null : !f.type.startsWith("image/") ? "Please choose an image file" : f.size > MAX_BYTES ? "Image must be 5 MB or smaller" : null;

type Meta = { title: string; caption: string; placement: ImagePlacement; sortOrder: string };

/** Upload (image = null) or edit an image, optionally replacing its file. */
function ImageForm({ image, defaultPlacement, onDone }: { image: SiteImage | null; defaultPlacement: ImagePlacement; onDone: () => void }) {
  const { t } = useAdminT();
  const [meta, setMeta] = useState<Meta>({
    title: image?.title ?? "",
    caption: image?.caption ?? "",
    placement: image?.placement ?? defaultPlacement,
    sortOrder: String(image?.sortOrder ?? 0),
  });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const preview = usePreview(file);

  const save = useAdminMutation(
    () => {
      const fd = new FormData();
      Object.entries({ ...meta, sortOrder: meta.sortOrder || "0" }).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append("file", file);
      return image ? patchForm<SiteImage>(`/images/${image.id}`, fd) : postForm<SiteImage>("/images", fd);
    },
    { success: image ? t.common.saved : "Image uploaded", invalidate: INVALIDATE, onSuccess: onDone },
  );

  const set = (k: keyof Meta) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setMeta({ ...meta, [k]: e.target.value });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const te = meta.title.trim() ? null : t.common.required;
        const fe = !image && !file ? "Choose an image file" : fileError;
        setTitleError(te);
        setFileError(fe);
        if (!te && !fe) save.mutate();
      }}
      className="grid gap-5 md:grid-cols-[240px_1fr]"
    >
      <div className="flex flex-col gap-2">
        <label
          htmlFor="img-file"
          className={cn(
            "relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed bg-canvas text-[13px] font-semibold text-ink-3 transition-colors hover:border-brand hover:text-brand",
            fileError ? "border-red-400" : "border-stroke",
          )}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={preview} alt="Selected image preview" className="size-full object-cover" />
          ) : image ? (
            <Image src={image.url} alt={image.title} fill sizes="240px" className="object-cover" />
          ) : (
            <>
              <ImagePlus className="size-7" aria-hidden="true" />
              Choose image
              <span className="text-xs font-normal">JPG, PNG, WEBP · max 5 MB</span>
            </>
          )}
        </label>
        <input
          id="img-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            const err = checkFile(f);
            setFileError(err);
            setFile(err ? null : f);
            if (f && !err && !meta.title) setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") }));
          }}
        />
        {image && <p className="m-0 text-center text-xs text-ink-3">Click the image to replace the file</p>}
        {fileError && <p className="m-0 text-xs font-medium text-red-600">{fileError}</p>}
      </div>
      <div className="flex flex-col gap-4">
        <FormGrid>
          <Field label="Title" htmlFor="img-title" error={titleError ?? undefined} className="sm:col-span-2">
            <Input id="img-title" maxLength={120} aria-invalid={!!titleError} value={meta.title} onChange={set("title")} />
          </Field>
          <Field label="Caption" htmlFor="img-caption" optional={t.common.optional} className="sm:col-span-2">
            <Input id="img-caption" maxLength={300} value={meta.caption} onChange={set("caption")} />
          </Field>
          <Field label="Where to show" htmlFor="img-place" hint={placementOptions(image?.placement).find((p) => p.value === meta.placement)?.hint}>
            <Select id="img-place" value={meta.placement} onChange={set("placement")}>
              {placementOptions(image?.placement).map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Order" htmlFor="img-order" hint="Lower numbers show first">
            <Input id="img-order" type="number" min={0} value={meta.sortOrder} onChange={set("sortOrder")} />
          </Field>
        </FormGrid>
        <div className="mt-auto flex justify-end gap-2 border-t border-stroke pt-4">
          <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
          <Button type="submit" disabled={save.isPending}>
            <Upload /> {save.isPending ? t.common.saving : image ? t.common.save : "Upload image"}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function GalleryPage() {
  const { t } = useAdminT();
  const { data: images, isLoading, error, refetch } = useQuery({ queryKey: ["admin-images"], queryFn: () => get<SiteImage[]>("/images/all") });
  const [editing, setEditing] = useState<{ image: SiteImage | null; placement: ImagePlacement } | null>(null);
  const [deleting, setDeleting] = useState<SiteImage | null>(null);

  const toggle = useAdminMutation(
    (img: SiteImage) => {
      const fd = new FormData();
      fd.append("isActive", String(!img.isActive));
      return patchForm<SiteImage>(`/images/${img.id}`, fd);
    },
    { success: (img) => (img.isActive ? "Image is now visible" : "Image hidden from website"), invalidate: INVALIDATE },
  );
  const remove = useAdminMutation((img: SiteImage) => del(`/images/${img.id}`), {
    success: t.common.deleted,
    invalidate: INVALIDATE,
    onSuccess: () => setDeleting(null),
  });

  const sections: { placement: ImagePlacement; title: string; description: string; empty: string }[] = [
    {
      placement: "HERO",
      title: "Home page banner",
      description: "The big photo at the top of the home page. Upload several and they rotate every 5 seconds; lower order shows first.",
      empty: "No banner yet — the home page shows a placeholder. Upload a wide photo (about 1200 × 800 px).",
    },
    { placement: "GALLERY", title: "Gallery", description: "Photos in the Gallery section of the home page.", empty: "No gallery photos yet." },
    ...(images?.some((i) => i.placement === "OTHER") ? [{ placement: "OTHER" as ImagePlacement, title: "Other", description: "Stored but not shown on the website.", empty: "" }] : []),
    ...(images?.some((i) => i.placement === "VEHICLE")
      ? [{ placement: "VEHICLE" as ImagePlacement, title: "Vehicles (old)", description: "No longer used — set photos on each vehicle instead.", empty: "" }]
      : []),
  ];

  const card = (img: SiteImage, live: boolean) => (
    <figure key={img.id} className={cn("group m-0 overflow-hidden rounded-xl border border-stroke bg-white", !img.isActive && "opacity-65")}>
      <button
        type="button"
        onClick={() => setEditing({ image: img, placement: img.placement })}
        className="relative block aspect-[4/3] w-full cursor-pointer bg-canvas"
        aria-label={`${t.common.edit} ${img.title}`}
      >
        <Image src={img.url} alt={img.title} fill sizes="300px" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        {live && (
          <span className="absolute top-2 left-2">
            <Badge tone="success" className="bg-white/95">● Live on website</Badge>
          </span>
        )}
      </button>
      <figcaption className="flex flex-col gap-1.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-1 text-[13.5px] font-semibold text-ink-1">{img.title}</span>
          <ActiveBadge active={!!img.isActive} labels={{ active: "Visible", inactive: "Hidden" }} />
        </div>
        {img.caption && <span className="line-clamp-1 text-xs text-ink-3">{img.caption}</span>}
        <div className="mt-1 flex items-center justify-between border-t border-stroke-soft pt-2">
          <span className="text-xs text-ink-3">#{img.sortOrder}{img.size ? ` · ${Math.round(img.size / 1024)} KB` : ""}</span>
          <span className="flex gap-0.5">
            <IconButton label={t.common.edit} onClick={() => setEditing({ image: img, placement: img.placement })}><Pencil /></IconButton>
            <IconButton label={img.isActive ? "Hide" : "Show"} onClick={() => toggle.mutate(img)} disabled={toggle.isPending}>
              {img.isActive ? <EyeOff /> : <Eye />}
            </IconButton>
            <IconButton label="Open" onClick={() => window.open(img.url, "_blank", "noopener")}><ExternalLink /></IconButton>
            <IconButton label={t.common.delete} onClick={() => setDeleting(img)} className="hover:bg-red-50 hover:text-red-600"><Trash2 /></IconButton>
          </span>
        </div>
      </figcaption>
    </figure>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.gallery.title} description={t.gallery.subtitle} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] text-sky-900">
        <span className="flex items-center gap-2">
          <Bus className="size-4 shrink-0" aria-hidden="true" />
          Photos for “Our vehicles” are set on each bus in Vehicles / Buses.
        </span>
        <Link href="/admin/vehicles" className={buttonClass("secondary", "sm")}>{t.nav.vehicles}</Link>
      </div>

      {isLoading ? (
        <BlockSkeleton className="h-72" />
      ) : error ? (
        <Card><ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} /></Card>
      ) : (
        sections.map((sec) => {
          const list = (images ?? []).filter((i) => i.placement === sec.placement);
          return (
            <Card key={sec.placement}>
              <CardHeader
                title={`${sec.title} (${list.length})`}
                subtitle={sec.description}
                action={
                  sec.placement !== "VEHICLE" && (
                    <Button size="sm" onClick={() => setEditing({ image: null, placement: sec.placement })}>
                      <ImagePlus /> Upload
                    </Button>
                  )
                }
                className="border-b border-stroke pb-4"
              />
              <div className="p-5">
                {list.length === 0 ? (
                  <EmptyState
                    icon={Images}
                    title={sec.empty || t.common.emptyTitle}
                    className="py-8"
                    action={
                      <Button variant="secondary" onClick={() => setEditing({ image: null, placement: sec.placement })}>
                        <ImagePlus /> Upload
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
                    {list.map((img) => card(img, sec.placement === "HERO" && !!img.isActive))}
                  </div>
                )}
              </div>
            </Card>
          );
        })
      )}

      <Modal
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.image ? `${t.common.edit}: ${editing.image.title}` : `Upload: ${editing ? placementLabel(editing.placement) : ""}`}
        size="xl"
      >
        {editing && (
          <ImageForm
            key={editing.image?.id ?? `new-${editing.placement}`}
            image={editing.image}
            defaultPlacement={editing.placement}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`${t.common.delete}: ${deleting?.title ?? ""}`}
        description={`The file is also removed from storage. ${t.common.cannotUndo}`}
        confirmLabel={t.common.delete}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  );
}
