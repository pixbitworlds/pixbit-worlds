export type LogoEntry = {
  image: HTMLImageElement;
  status: "loading" | "ready" | "error";
};

export type LogoCache = {
  get: (url: string) => HTMLImageElement | undefined;
  subscribe: (listener: () => void) => () => void;
  size: () => number;
};

/** Bounded in-memory cache for planet logos with error tracking and subscriber notifications. */
export function createLogoCache(maxEntries = 100): LogoCache {
  const entries = new Map<string, LogoEntry>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  function get(url: string): HTMLImageElement | undefined {
    const existing = entries.get(url);
    if (existing) {
      entries.delete(url);
      entries.set(url, existing);
      if (existing.status === "loading" && existing.image.complete) {
        existing.status = existing.image.naturalWidth > 0 ? "ready" : "error";
      }
      return existing.status === "ready" && existing.image.naturalWidth > 0
        ? existing.image
        : undefined;
    }

    if (entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }

    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    const entry: LogoEntry = { image, status: "loading" };
    image.onload = () => {
      entry.status = image.naturalWidth > 0 ? "ready" : "error";
      notify();
    };
    image.onerror = () => {
      entry.status = "error";
      notify();
    };
    entries.set(url, entry);
    image.src = url;
    return undefined;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { get, subscribe, size: () => entries.size };
}

export const sharedLogoCache = createLogoCache();
