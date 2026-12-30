import archivo from '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url';
import { forwardRef } from 'react';
import { nameOf, voiceOf, type Library } from './library';
import { INK, stoneColour } from './palette';
import type { Draft } from './playlist';
import { StonesInPlace } from './scene/Glyph';

const WIDTH = 600;
const HEIGHT = 900;
const FAMILY = "'Archivo Variable', Archivo, 'Helvetica Neue', Arial, sans-serif";

/** A playlist's name on two lines at most, breaking before "to" when it has one. */
function titleLines(name: string) {
  const words = name.split(' ');
  const turn = words.indexOf('to');
  if (turn > 0) return [words.slice(0, turn).join(' '), words.slice(turn).join(' ')];
  if (words.length < 2 || name.length < 12) return [name];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

/** A playlist as a poster: its name, its stones where they sit in the block, and its songs each in their own voice. */
export const Poster = forwardRef<SVGSVGElement, { library: Library; draft: Draft }>(function Poster(
  { library, draft },
  ref,
) {
  const lines = titleLines(draft.name);
  const size = Math.min(88, (WIDTH - 90) / (Math.max(...lines.map((line) => line.length)) * 0.5));
  const rows = draft.songs.slice(0, 12);
  const listTop = HEIGHT - 110 - rows.length * 30;
  const drawingTop = 70 + lines.length * size * 0.92 + 16;
  return (
    <svg
      ref={ref}
      className="poster"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Poster of the playlist ${draft.name}`}
      fontFamily={FAMILY}
    >
      <rect
        x="1.5"
        y="1.5"
        width={WIDTH - 3}
        height={HEIGHT - 3}
        fill="#ffffff"
        stroke={INK}
        strokeWidth="3"
      />
      {lines.map((line, i) => (
        <text
          key={line}
          x="40"
          y={70 + size * 0.74 + i * size * 0.92}
          fontSize={size}
          fontWeight="600"
          letterSpacing={-size * 0.055}
          fill={INK}
        >
          {line}
        </text>
      ))}
      <g transform={`translate(70 ${drawingTop})`}>
        <StonesInPlace
          library={library}
          stones={draft.songs}
          colourOf={(stone) => stoneColour(library.songs[stone].mood.id, null)}
          edge={INK}
          width={WIDTH - 140}
          height={Math.max(120, listTop - drawingTop - 40)}
        />
      </g>
      {rows.map((song, i) => (
        <text
          key={song}
          x="40"
          y={listTop + i * 30}
          fontSize="24"
          letterSpacing="-0.6"
          fill={INK}
          style={voiceOf(library.songs[song])}
        >
          {nameOf(library.songs[song])}
        </text>
      ))}
      <text x="40" y={HEIGHT - 44} fontSize="17" fill={INK}>
        powered by{' '}
        <tspan fontSize="20" fontWeight="700" letterSpacing="-0.6">
          being good
        </tspan>
        <tspan fontSize="20" fontWeight="700" fill="#e2471b">
          .
        </tspan>
      </text>
    </svg>
  );
});

const asDataURL = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Saves the poster as a picture. The drawing is turned into an image with the typeface packed
 * inside it, so the song names keep their own widths and weights wherever the picture is opened.
 */
export async function keepPoster(poster: SVGSVGElement, name: string) {
  const font = await asDataURL(await (await fetch(archivo)).blob());
  const copy = poster.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(WIDTH * 2));
  copy.setAttribute('height', String(HEIGHT * 2));
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `@font-face{font-family:'Archivo Variable';font-weight:100 900;font-stretch:62% 125%;src:url(${font}) format('woff2');}`;
  copy.prepend(style);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * 2;
  canvas.height = HEIGHT * 2;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!picture) throw new Error('The poster could not be made.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(picture);
  link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-poster.png`;
  link.click();
  URL.revokeObjectURL(link.href);
}
