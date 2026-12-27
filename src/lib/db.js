const DB_NAME = 'my-smart-print-db';
const DB_VERSION = 2;
const STORES = ['documents', 'orders', 'settings', 'photos'];

let dbPromise = null;

export function openDB() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('This browser does not support local IndexedDB storage.'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        STORES.forEach((name) => {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: name === 'settings' ? 'key' : 'id' });
          }
        });
      };
      request.onsuccess = () => {
        const db = request.result;
        // If another tab upgrades the database, release this connection so it is not blocked.
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error || new Error('Could not open local storage.'));
      };
      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('Local storage is blocked by another open tab. Close other tabs and try again.'));
      };
    });
  }
  return dbPromise;
}

async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function put(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Could not save data.'));
  });
}

async function remove(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Could not delete item.'));
  });
}

export async function getDocuments() {
  const docs = await getAll('documents');
  return docs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function putDocument(doc) {
  return put('documents', doc);
}

export function deleteDocumentRecord(id) {
  return remove('documents', id);
}

export async function getOrders() {
  const orders = await getAll('orders');
  return orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function putOrder(order) {
  return put('orders', order);
}

export function deleteOrderRecord(id) {
  return remove('orders', id);
}

export async function getPhotos() {
  const photos = await getAll('photos');
  return photos.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function putPhoto(photo) {
  return put('photos', photo);
}

export function deletePhotoRecord(id) {
  return remove('photos', id);
}

export async function getSetting(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const request = tx.objectStore('settings').get(key);
    request.onsuccess = () => resolve(request.result?.value);
    request.onerror = () => reject(request.error);
  });
}

export async function setSetting(key, value) {
  return put('settings', { key, value });
}

/**
 * Replace documents, photos, orders and pricing in one atomic transaction.
 * Admin credentials stored in settings are left untouched.
 */
export async function replaceAllData({ documents = [], orders = [], photos = [], pricing = null }) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['documents', 'photos', 'orders', 'settings'], 'readwrite');
    const docsStore = tx.objectStore('documents');
    const photosStore = tx.objectStore('photos');
    const ordersStore = tx.objectStore('orders');
    docsStore.clear();
    photosStore.clear();
    ordersStore.clear();
    documents.forEach((doc) => docsStore.put(doc));
    photos.forEach((photo) => photosStore.put(photo));
    orders.forEach((order) => ordersStore.put(order));
    if (pricing) {
      tx.objectStore('settings').put({ key: 'pricing', value: pricing });
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Could not restore backup.'));
  });
}
