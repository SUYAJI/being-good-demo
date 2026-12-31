/**
 * What is being listened to, and the rules for moving between songs. These are the first
 * explorer's listening rules without its player bar: a playlist plays in order, trying one
 * song sets the playlist aside and can come back to the same place, and an edited playlist
 * carries on only if the song that is playing is still in it.
 *
 * Songs are named by their place in the song list. Nothing here touches the sound itself.
 */
export type Queue = { songs: number[]; at: number };
export type Listening = {
  /** The song that is loaded, or null when nothing is. */
  song: number | null;
  playing: boolean;
  /** The playlist being played, when the loaded song is part of one. */
  queue: Queue | null;
  /** A playlist set aside while one song is tried, and how far into its song it was. */
  aside: (Queue & { time: number }) | null;
};

export const silent: Listening = { song: null, playing: false, queue: null, aside: null };

/** Try one song. A playlist that was playing is set aside, not thrown away. */
export function tryOne(now: Listening, song: number, time = 0): Listening {
  const aside = now.queue ? { ...now.queue, time } : now.aside;
  return { song, playing: true, queue: null, aside };
}

/** Play a playlist in its order, from one of its places. */
export function playAll(songs: number[], at = 0): Listening {
  if (!songs.length) return silent;
  const place = Math.max(0, Math.min(songs.length - 1, at));
  return {
    song: songs[place],
    playing: true,
    queue: { songs: [...songs], at: place },
    aside: null,
  };
}

/** Move along the playlist. Past either end, nothing changes. */
export function move(now: Listening, by: number): Listening {
  const queue = now.queue;
  if (!queue || queue.at + by < 0 || queue.at + by >= queue.songs.length) return now;
  const at = queue.at + by;
  return { ...now, song: queue.songs[at], playing: true, queue: { ...queue, at } };
}

/** A song has played to its end: a playlist goes on to its next song, anything else rests. */
export function ended(now: Listening): Listening {
  const next = move(now, 1);
  return next === now ? { ...now, playing: false } : next;
}

export const pause = (now: Listening): Listening => ({ ...now, playing: false });
export const resume = (now: Listening): Listening =>
  now.song === null ? now : { ...now, playing: true };

/** Go back to the playlist that was set aside, at the song it had reached. */
export function goBack(now: Listening): { listening: Listening; time: number } {
  if (!now.aside) return { listening: now, time: 0 };
  const { time, ...queue } = now.aside;
  return {
    listening: { song: queue.songs[queue.at], playing: true, queue, aside: null },
    time,
  };
}

/**
 * The playlist was edited. If the song that is loaded kept its place in the new order, or moved,
 * the new order follows it. If it was replaced, the song that took its place is loaded instead,
 * playing if the old one was playing, so the player never holds a song the playlist has dropped.
 */
export function follow(now: Listening, songs: number[]): Listening {
  const align = <Q extends Queue>(queue: Q): Q => {
    const kept = songs.indexOf(queue.songs[queue.at]);
    const at = kept < 0 ? Math.min(queue.at, songs.length - 1) : kept;
    return { ...queue, songs: [...songs], at };
  };
  if (!songs.length)
    return { ...now, queue: null, aside: null, playing: now.queue ? false : now.playing };
  const queue = now.queue ? align(now.queue) : null;
  const aside = now.aside ? align(now.aside) : null;
  return { ...now, song: queue ? queue.songs[queue.at] : now.song, queue, aside };
}
