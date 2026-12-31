import { artistOf, nameOf, voiceOf, type Library } from './library';
import { stoneColour } from './palette';
import { Glyph } from './scene/Glyph';

/**
 * A song, named the same way wherever one is named in a sentence or on a control: its stone in
 * its mood's colour, its title in its own type, and "by" its artist. A title on its own can read
 * as an instruction, as "Surprise Me" does. Set like this it can only be a song.
 */
export function SongName({
  library,
  song,
  stone = true,
  by = true,
}: {
  library: Library;
  song: number;
  /** Draw the song's stone before its title. */
  stone?: boolean;
  /** Follow the title with its artist. */
  by?: boolean;
}) {
  const item = library.songs[song];
  return (
    <span className="song-name">
      {stone && (
        <span className="song-stone" aria-hidden>
          <Glyph
            stone={library.stones[song]}
            colour={stoneColour(item.mood.id, null)}
            edge="currentColor"
          />
        </span>
      )}
      <b style={voiceOf(item)}>{nameOf(item)}</b>
      {by && artistOf(item) && (
        <>
          {' '}
          <span className="song-by">by {artistOf(item)}</span>
        </>
      )}
    </span>
  );
}
