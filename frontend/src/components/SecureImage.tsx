"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { fetchFileUrl } from "@/lib/files";

interface SecureImageProps {
  /** Id of a private file (GET /files/:id). */
  fileId: string;
  alt: string;
  className?: string;
  /** Shown if the file cannot be loaded (deleted, no access...). */
  fallback?: ReactNode;
}

/**
 * An image stored as a private file. It is fetched with the user's token and
 * shown through a `blob:` URL, revoked when the component unmounts or the
 * file changes. (If a Content-Security-Policy is added, img-src needs blob:.)
 */
export function SecureImage({ fileId, alt, className = "", fallback = null }: SecureImageProps) {
  const t = useTranslations("common.files");
  // Keyed by file id, so a stale result is never shown for a new file.
  const [loaded, setLoaded] = useState<{ fileId: string; url: string | null }>({ fileId: "", url: null });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    fetchFileUrl(fileId)
      .then((url) => {
        if (cancelled) return URL.revokeObjectURL(url);
        objectUrl = url;
        setLoaded({ fileId, url });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ fileId, url: null });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  if (loaded.fileId !== fileId) {
    return <div className={`${className} animate-pulse bg-gray-100`} role="img" aria-label={t("loading", { name: alt })} />;
  }
  if (!loaded.url) return <>{fallback}</>;
  // A plain <img>: next/image cannot fetch authenticated files (see lib/files.ts).
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={loaded.url} alt={alt} className={className} />;
}
