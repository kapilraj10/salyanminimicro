import { env } from "../config/env";
import { ApiError } from "../utils/response";

/** Shape returned by the drive API for an uploaded file (fields we use). */
export type DriveMedia = {
  id: string;
  publicUrl: string;
  mimeType: string;
  size: number;
};

const authHeader = () => ({ Authorization: `Bearer ${env.DRIVE_API_KEY}` });

/** Uploads a file to the drive API. The API key never leaves the backend. */
export async function uploadMedia(file: Express.Multer.File): Promise<DriveMedia> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);

  const res = await fetch(`${env.DRIVE_API_URL}/media/upload`, { method: "POST", headers: authHeader(), body: form });
  if (!res.ok) {
    console.error("Drive upload failed", res.status, await res.text().catch(() => ""));
    throw new ApiError(502, "Image upload to storage failed");
  }
  const media = (await res.json()) as DriveMedia;
  if (!media.id || !media.publicUrl) throw new ApiError(502, "Storage returned an unexpected response");
  return media;
}

/** Deletes a file from the drive API. A missing file (404) counts as deleted. */
export async function deleteMedia(mediaId: string) {
  const res = await fetch(`${env.DRIVE_API_URL}/media/${encodeURIComponent(mediaId)}`, {
    method: "DELETE",
    headers: authHeader(),
  });
  if (!res.ok && res.status !== 404) {
    console.error("Drive delete failed", res.status, await res.text().catch(() => ""));
    throw new ApiError(502, "Could not delete the image from storage");
  }
}
