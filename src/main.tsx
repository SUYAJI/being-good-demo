import { createRoot } from 'react-dom/client';
// Self-hosted (OFL) so the Explorer still loads no external fonts.
import '@fontsource-variable/archivo/wdth.css';

const root = createRoot(document.getElementById('root')!);

// On this branch the new explorer opens by default. The one that is live today
// is still here, unchanged, at ?classic.
if (new URLSearchParams(location.search).has('classic')) {
  await Promise.all([
    import('@fontsource/ibm-plex-mono/400.css'),
    import('@fontsource/ibm-plex-mono/500.css'),
    import('@fontsource/ibm-plex-mono/600.css'),
    import('./style.css'),
    import('./playlist.css'),
    import('./interaction.css'),
    import('./guided.css'),
    import('./stage.css'),
  ]);
  const { default: App } = await import('./App');
  root.render(<App />);
} else {
  await import('./next/next.css');
  const { ExplorerNext } = await import('./next/ExplorerNext');
  root.render(<ExplorerNext />);
}
