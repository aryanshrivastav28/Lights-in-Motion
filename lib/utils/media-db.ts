const DB_NAME = "LIM_STORE_MEDIA_DB_V1";
const STORE_NAME = "products_media";
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      return reject(new Error("IndexedDB not available"));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "productId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveMediaToDB(
  productId: string,
  data: { images?: string[]; video?: string }
): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const cleanImages = data.images
        ? data.images.filter((img, idx, arr) => arr.indexOf(img) === idx)
        : undefined;
      const cleanData = {
        ...data,
        ...(cleanImages ? { images: cleanImages } : {}),
      };

      store.put({ productId, ...cleanData, updatedAt: Date.now() });
      if (productId.toLowerCase() !== productId) {
        store.put({ productId: productId.toLowerCase(), ...cleanData, updatedAt: Date.now() });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Could not save media to IndexedDB:", err);
  }
}

export async function getMediaFromDB(
  productId: string
): Promise<{ images?: string[]; video?: string } | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(productId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaFromDB(productId: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(productId);
      if (productId.toLowerCase() !== productId) {
        store.delete(productId.toLowerCase());
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Could not delete media from IndexedDB:", err);
  }
}

export async function getAllMediaFromDB(): Promise<
  Record<string, { images?: string[]; video?: string }>
> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const map: Record<string, { images?: string[]; video?: string }> = {};
        (req.result || []).forEach((item: any) => {
          map[item.productId] = item;
        });
        resolve(map);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return {};
  }
}
