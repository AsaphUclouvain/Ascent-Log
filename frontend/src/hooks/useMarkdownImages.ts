"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import {
  clearCachedImages,
  readCachedImages,
  writeCachedImage,
} from "@/lib/markdownImageCache";

export const LOCAL_IMAGE_PREFIX = "local-image:";
const LOCAL_IMAGE_RE = /local-image:[A-Za-z0-9-]+/g;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/bmp",
]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface PendingMarkdownImage {
  token: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  alt: string;
  previewUrl: string;
  file: File;
  width?: number;
  height?: number;
}

export interface MarkdownImageController {
  images: PendingMarkdownImage[];
  loading: boolean;
  error: string | null;
  addImage: (file: File) => Promise<PendingMarkdownImage>;
  resolveSrc: (src: string) => string | undefined;
  uploadReferenced: (sources: Record<string, string>) => Promise<Record<string, string>>;
  clear: () => Promise<void>;
  clearError: () => void;
}

function newImageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function altFromFilename(filename: string): string {
  const base = (filename || "image").replace(/\.[^.]+$/, "").trim() || "image";
  return base.replace(/[[\]()]/g, "");
}

function loadImageSize(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function replaceTokens(source: string, mapping: Record<string, string>): string {
  return source.replace(LOCAL_IMAGE_RE, (token) => mapping[token] ?? token);
}

export function useMarkdownImages(): MarkdownImageController {
  const [images, setImages] = useState<PendingMarkdownImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imagesRef = useRef<PendingMarkdownImage[]>([]);
  const uploadedRef = useRef<Record<string, string>>({});

  const commit = useCallback((next: PendingMarkdownImage[]) => {
    imagesRef.current = next;
    setImages(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    readCachedImages().then((records) => {
      if (cancelled || records.length === 0) return;
      const known = new Set(imagesRef.current.map((image) => image.token));
      const restored = records
        .filter((record) => !known.has(record.token))
        .map((record) => {
          const file = new File([record.blob], record.filename, { type: record.contentType });
          return {
            token: record.token,
            filename: record.filename,
            contentType: record.contentType,
            sizeBytes: record.sizeBytes,
            alt: altFromFilename(record.filename),
            previewUrl: URL.createObjectURL(file),
            file,
          } satisfies PendingMarkdownImage;
        });
      if (restored.length > 0) commit([...imagesRef.current, ...restored]);
    });
    return () => {
      cancelled = true;
    };
  }, [commit]);

  const previewByToken = useMemo(
    () => new Map(images.map((image) => [image.token, image.previewUrl])),
    [images],
  );

  const resolveSrc = useCallback((src: string) => {
    const value = src.trim();
    if (!value.startsWith(LOCAL_IMAGE_PREFIX)) return undefined;
    return previewByToken.get(value);
  }, [previewByToken]);

  const addImage = useCallback(async (file: File) => {
    setError(null);
    const contentType = (file.type || "").toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      const message = `Unsupported image type. Use ${Array.from(ALLOWED_IMAGE_TYPES).join(", ")}.`;
      setError(message);
      throw new Error(message);
    }
    if (file.size > MAX_IMAGE_BYTES) {
      const message = `Image must be smaller than ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.`;
      setError(message);
      throw new Error(message);
    }

    setLoading(true);
    try {
      const token = `${LOCAL_IMAGE_PREFIX}${newImageId()}`;
      const previewUrl = URL.createObjectURL(file);
      const dimensions = await loadImageSize(previewUrl);
      const pending: PendingMarkdownImage = {
        token,
        filename: file.name || "image",
        contentType,
        sizeBytes: file.size,
        alt: altFromFilename(file.name),
        previewUrl,
        file,
        width: dimensions?.width,
        height: dimensions?.height,
      };
      commit([...imagesRef.current, pending]);
      await writeCachedImage({
        token,
        filename: pending.filename,
        contentType,
        sizeBytes: pending.sizeBytes,
        blob: file,
      });
      return pending;
    } finally {
      setLoading(false);
    }
  }, [commit]);

  const uploadReferenced = useCallback(async (sources: Record<string, string>) => {
    const tokens = new Set<string>();
    for (const source of Object.values(sources)) {
      for (const token of source.match(LOCAL_IMAGE_RE) ?? []) tokens.add(token);
    }
    if (tokens.size === 0) return sources;

    setLoading(true);
    setError(null);
    try {
      const mapping: Record<string, string> = {};
      for (const token of Array.from(tokens)) {
        const alreadyUploaded = uploadedRef.current[token];
        if (alreadyUploaded) {
          mapping[token] = alreadyUploaded;
          continue;
        }
        const image = imagesRef.current.find((item) => item.token === token);
        if (!image) {
          throw new Error("A cached image is missing. Re-add it and try again.");
        }
        const uploaded = await api.uploadImage(image.file);
        const reference = `image:${uploaded.id}`;
        uploadedRef.current[token] = reference;
        mapping[token] = reference;
      }

      const replaced: Record<string, string> = {};
      for (const [key, source] of Object.entries(sources)) {
        replaced[key] = replaceTokens(source, mapping);
      }
      return replaced;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Image upload failed";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(async () => {
    imagesRef.current.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    commit([]);
    uploadedRef.current = {};
    setError(null);
    await clearCachedImages();
  }, [commit]);

  const clearError = useCallback(() => setError(null), []);

  return {
    images,
    loading,
    error,
    addImage,
    resolveSrc,
    uploadReferenced,
    clear,
    clearError,
  };
}
