import { useSyncExternalStore } from 'react';

/** Where you are: story, place/ID, scene/ID, cast/ID, library/SHELF/ID, gallery or publish. Kept in the address, so Back works. */
const read = () => decodeURIComponent(window.location.hash.replace(/^#\/?/, ''));
const listen = (run: () => void) => {
  window.addEventListener('hashchange', run);
  return () => window.removeEventListener('hashchange', run);
};
export const useRoute = () => useSyncExternalStore(listen, read).split('/');
export const go = (path: string) => { window.location.hash = `#/${path}`; };
/** Goes somewhere without adding a step to Back. */
export const swapTo = (path: string) => { window.location.replace(`#/${path}`); };
