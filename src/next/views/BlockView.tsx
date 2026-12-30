import { useMemo, useRef, useState } from 'react';
import { nameOf, touching, type Library } from '../library';
import { INK, PAPER, paleOf, stoneColour } from '../palette';
import { Block, type Look } from '../scene/Block';
import { StonesInPlace } from '../scene/Glyph';
import { Marker, Turn } from '../scene/Marker';
import { Scene } from '../scene/Stone';
import { position } from '../sound';
import { useExplorer } from '../store';

/**
 * The library as the solid block. It opens to the stone in focus, which always shows. The stones
 * touching it keep their colours, and the rest go pale. Everything nearer to you than the stone
 * in focus is lifted away, so nothing pale can ever stand in front of it.
 */
export function BlockView({ library }: { library: Library }) {
  const song = useExplorer((state) => state.song);
  const pick = useExplorer((state) => state.pick);
  const [open, setOpen] = useState(true);
  const dot = useRef<HTMLElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const looks = useMemo(() => {
    const beside = new Set(touching(library, song));
    return library.songs.map((item, index): Look => {
      const colour = stoneColour(item.mood.id, null);
      if (!open || index === song) return { colour, shown: 'always' };
      if (beside.has(index)) return { colour, shown: 'cut' };
      return { colour: paleOf(colour, PAPER), shown: 'behind' };
    });
  }, [library, song, open]);
  return (
    <div className="stage">
      <Scene
        units={7.4}
        still
        touch
        flat={
          <svg viewBox="0 0 600 600" aria-hidden>
            <StonesInPlace
              library={library}
              stones={library.songs.map((_, index) => index)}
              colourOf={(stone) => looks[stone].colour}
              edge={INK}
              width={600}
              height={600}
              here={song}
            />
          </svg>
        }
      >
        <Turn />
        <Block
          library={library}
          looks={looks}
          edge={INK}
          openTo={open ? song : null}
          onPick={(stone) => pick(stone, position())}
        />
        <Marker at={library.middles[song]} marks={[dot, tag]} />
      </Scene>
      <i className="dot here" ref={dot} aria-hidden />
      <p className="tag" ref={tag} aria-hidden>
        {nameOf(library.songs[song])}
      </p>
      <button className="chip stage-tool" aria-pressed={open} onClick={() => setOpen(!open)}>
        {open ? 'Close the block' : 'Open to this stone'}
      </button>
    </div>
  );
}
