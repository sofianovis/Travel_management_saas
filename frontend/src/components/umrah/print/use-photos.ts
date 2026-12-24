import { useEffect, useState } from "react";
import { fetchPortrait } from "@/lib/files";

/** Fetched together: more would only wait for each other. */
const AT_ONCE = 4;

/** What a person needs to be printed with their photo. */
export interface Portrait {
  id: string;
  photoFileId: string | null;
}

/**
 * The photos of these people, by their id, as `data:` URLs small enough to
 * print a whole group. One that cannot be read is left out. They are kept only
 * while the component is there.
 */
export function usePhotos(people: readonly Portrait[]) {
  const wanted = people.flatMap(({ id, photoFileId }) => (photoFileId ? [{ id, photoFileId }] : []));
  const key = wanted.map(({ photoFileId }) => photoFileId).join();
  const [read, setRead] = useState<{ key: string; photos: ReadonlyMap<string, string>; count: number }>({ key: "", photos: new Map(), count: 0 });

  useEffect(() => {
    let left = false;
    const queue = [...wanted];
    const photos = new Map<string, string>();
    let count = 0;
    const work = async () => {
      for (let next = queue.shift(); next && !left; next = queue.shift()) {
        const photo = await fetchPortrait(next.photoFileId).catch(() => null);
        if (photo) photos.set(next.id, photo);
        count++;
        if (!left) setRead({ key, photos: new Map(photos), count });
      }
    };
    for (let i = 0; i < AT_ONCE; i++) void work();
    return () => {
      left = true;
    };
    // `wanted` is made again at each render; `key` says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const count = read.key === key ? read.count : 0;
  return {
    photos: read.key === key ? read.photos : (new Map() as ReadonlyMap<string, string>),
    count,
    total: wanted.length,
    ready: count === wanted.length,
  };
}
