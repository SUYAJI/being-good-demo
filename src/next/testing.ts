import { vi } from 'vitest';
import atlasText from '../../public/data/atlas.json?raw';
import sceneText from '../../public/data/scene.json?raw';
import stonesText from '../../public/data/stones.json?raw';
import { setTransport } from '../api';
import { handle } from '../staticBackend';

const published: Record<string, string> = {
  'scene.json': sceneText,
  'atlas.json': atlasText,
  'stones.json': stonesText,
};

/**
 * Serves the tests the library exactly as it is published, through the same loader a visitor's
 * browser uses. Anything else that is asked for, such as a song's saved outline, is not found.
 */
export function servePublishedLibrary() {
  vi.stubGlobal('fetch', async (asked: string | URL) => {
    const name = String(asked).split('/').pop() ?? '';
    return name in published ? new Response(published[name]) : new Response('', { status: 404 });
  });
  setTransport(handle);
}
