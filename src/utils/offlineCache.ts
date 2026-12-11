export const cache = {
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Quota exceeded or private mode — fail silently
    }
  },
  get<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

export const cacheKeys = {
  classes:     (userId: string)   => `aura:classes:${userId}`,
  subjects:    (userId: string)   => `aura:subjects:${userId}`,
  subject:     (subjectId: string) => `aura:subject:${subjectId}`,
  bibList:     (subjectId: string) => `aura:bib-list:${subjectId}`,
  bibSource:   (sourceId: string)  => `aura:bib-source:${sourceId}`,
  bibMarkdown: (pathOrUrl: string) => `aura:bib-md:${pathOrUrl}`,
  promptJobs:  (area: string)      => `aura:prompt-jobs:${area}`,
};
