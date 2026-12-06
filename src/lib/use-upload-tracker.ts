"use client";

import { discardUploadsAction } from "@/app/actions/uploads";
import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * Starts a form over whenever the admin leaves the page. Next.js keeps a page's
 * state when navigating away (it's hidden, not removed), so without this a
 * form would come back with stale, unsaved changes. Unsaved uploads are
 * deleted from storage. Use the returned `resetKey` as the form's React key;
 * `reset()` starts over on demand (e.g. a "Clear all" button).
 */
export function useResetOnLeave(uploads: UploadTracker) {
  const [resetKey, setResetKey] = useState(0);

  function reset() {
    uploads.releaseAll();
    setResetKey((k) => k + 1);
  }

  const resetOnLeave = useEffectEvent(reset);
  useLayoutEffect(() => () => resetOnLeave(), []);

  return { resetKey, reset };
}

export type UploadTracker = ReturnType<typeof useUploadTracker>;

function discard(urls: string[]) {
  if (urls.length) discardUploadsAction(urls).catch(() => {});
}

/**
 * Remembers the images a form uploaded that haven't been saved yet, so they
 * can be deleted from storage when they're removed, replaced or the form is
 * cleared. Images that are already saved are left alone: the server deletes
 * those when the record is saved without them (and it never deletes an image
 * that something still uses).
 */
export function useUploadTracker() {
  const pending = useRef(new Set<string>());
  // Bumped by `releaseAll()`. Uploads that finish for an older, cleared form are discarded.
  const generation = useRef(0);

  return useMemo(
    () => ({
      generation: () => generation.current,
      /** A new upload finished. `formGeneration` is `generation()` read when the form mounted. */
      add(url: string, formGeneration: number) {
        if (formGeneration !== generation.current) discard([url]);
        else pending.current.add(url);
      },
      /** These images left the form: deletes the ones uploaded here and never saved. */
      release(...urls: (string | null | undefined)[]) {
        discard(urls.filter((u): u is string => !!u && pending.current.delete(u)));
      },
      /** The form was cleared: deletes every unsaved upload. */
      releaseAll() {
        generation.current++;
        discard([...pending.current]);
        pending.current.clear();
      },
      /** The form was saved: its uploads are now in use. */
      commit() {
        pending.current.clear();
      },
    }),
    [],
  );
}
