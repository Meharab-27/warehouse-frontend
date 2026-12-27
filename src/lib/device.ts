/** Small key-value storage in the browser, for work done without a connection. */
type Name = "copies" | "outbox";
let opening: Promise<IDBDatabase> | undefined;
function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("stockflow", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("copies");
      request.result.createObjectStore("outbox");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((e) => {
    opening = undefined;
    throw e;
  });
  return opening;
}
async function run<T>(
  name: Name,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = work(tx.objectStore(name));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const read = <T>(name: Name, key: string) =>
  run<T | undefined>(name, "readonly", (s) => s.get(key));
export const readAll = <T>(name: Name) =>
  run<T[]>(name, "readonly", (s) => s.getAll());
export const write = (name: Name, key: string, value: unknown) =>
  run(name, "readwrite", (s) => s.put(value, key));
export const remove = (name: Name, key: string) =>
  run(name, "readwrite", (s) => s.delete(key));
export const clear = (name: Name) => run(name, "readwrite", (s) => s.clear());
