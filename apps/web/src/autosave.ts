import { type Project, parseProject } from './project';

/**
 * What was last open. In IndexedDB, because outlines and fonts are too large for localStorage.
 * Under the old name of the app, so that what was open before the new name still opens.
 */
const [DATABASE, STORE] = ['jinka-studio', 'project'];
/** What was on the screen, and the design or the card beside it. */
type Key = 'current' | 'other';

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const done = <R>(request: IDBRequest<R>) =>
    new Promise<R>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  const database = await done(opening);
  try {
    return await done(action(database.transaction(STORE, mode).objectStore(STORE)));
  } finally {
    database.close();
  }
}

/** Without `other`, that one is still as it was saved. Both in one transaction, because they can change places. */
export const saveOpen = (current: Project, other?: Project) =>
  run('readwrite', (store) => {
    if (other) store.put(other, 'other' satisfies Key);
    return store.put(current, 'current' satisfies Key);
  });

export async function loadSaved(key: Key): Promise<Project | null> {
  const saved: unknown = await run('readonly', (store) => store.get(key));
  return saved === undefined ? null : parseProject(saved);
}
