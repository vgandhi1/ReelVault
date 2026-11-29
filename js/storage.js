// ============================================================================
// Persistence Layer: LocalStorage v4 (+ v2/v3 Migration) & Lazy Firebase Sync
// ============================================================================
import {
  appState,
  STORAGE_KEYS,
  CATALOG_VERSION,
  normalizeItem,
  getFullStarterItems,
  getAllCategoryNames
} from './state.js';
import { generateId, showToast } from './utils.js';
import { enrichMissingBookCovers } from './enrichment.js';

const appId = typeof window !== 'undefined' && typeof window.__app_id !== 'undefined'
  ? window.__app_id
  : 'reelvault-default-app';
let db = null;
let auth = null;
let fsApi = null;
let hooks = {
  onRender: () => {}
};

export function setStorageHooks(newHooks) {
  hooks = { ...hooks, ...newHooks };
}

function getItemsCollectionRef(userId) {
  // Keeps existing Firestore collection path ('videos') for seamless backwards compatibility
  return fsApi.collection(db, 'artifacts', appId, 'users', userId, 'videos');
}

function getItemDocRef(userId, itemId) {
  return fsApi.doc(db, 'artifacts', appId, 'users', userId, 'videos', itemId);
}

function updateSyncUI(connected, uid) {
  const dot = document.getElementById('sync-dot');
  const statusText = document.getElementById('sync-status-text');
  const idDisplay = document.getElementById('user-id-display');
  if (!dot || !statusText || !idDisplay) return;
  if (connected) {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
    statusText.textContent = 'Cloud Vault Synced';
    statusText.className = 'text-emerald-400 font-medium';
    idDisplay.textContent = `Vault ID: ${uid}`;
  } else {
    dot.className = 'w-2 h-2 rounded-full bg-indigo-400';
    statusText.textContent = 'Local Browser Vault';
    statusText.className = 'text-indigo-400 font-medium';
    idDisplay.textContent = 'GitHub-ready localStorage mode';
  }
}

export function saveToLocalStorage() {
  try {
    localStorage.setItem(STORAGE_KEYS.ITEMS_V4, JSON.stringify(appState.items));
    localStorage.setItem(STORAGE_KEYS.CATS_V3, JSON.stringify(appState.customCategories));
  } catch (e) {
    console.error('LocalStorage save error:', e);
  }
}

function mergeMissingStarterCatalogIfNeeded() {
  const mergedVersion = localStorage.getItem(STORAGE_KEYS.CATALOG_MERGED);
  if (mergedVersion === CATALOG_VERSION) return false;

  const existingKeys = new Set(
    appState.items.map(it => `${it.mediaType}:${(it.youtubeId || it.title || '').toLowerCase()}`)
  );
  const starterAll = getFullStarterItems();
  const toAdd = [];

  for (const starter of starterAll) {
    const key = `${starter.mediaType}:${(starter.youtubeId || starter.title || '').toLowerCase()}`;
    if (!existingKeys.has(key)) {
      toAdd.push(starter);
      existingKeys.add(key);
    }
  }

  if (toAdd.length > 0) {
    appState.items = [...toAdd, ...appState.items];
  }
  localStorage.setItem(STORAGE_KEYS.CATALOG_MERGED, CATALOG_VERSION);
  return toAdd.length > 0;
}

function loadFromLocalStorage() {
  try {
    const savedV4 = localStorage.getItem(STORAGE_KEYS.ITEMS_V4);
    const savedV3 = localStorage.getItem(STORAGE_KEYS.LEGACY_ITEMS_V3);
    const savedV2 = localStorage.getItem(STORAGE_KEYS.LEGACY_VIDEOS_V2);
    const savedCatsV3 = localStorage.getItem(STORAGE_KEYS.CATS_V3);
    const savedCatsV2 = localStorage.getItem(STORAGE_KEYS.LEGACY_CATS_V2);

    if (savedV4) {
      const parsed = JSON.parse(savedV4);
      appState.items = Array.isArray(parsed)
        ? parsed.map(v => normalizeItem(v, v.mediaType || 'video'))
        : getFullStarterItems();
      if (mergeMissingStarterCatalogIfNeeded()) {
        saveToLocalStorage();
      }
    } else if (savedV3) {
      const parsedV3 = JSON.parse(savedV3).map(v => normalizeItem(v, v.mediaType || 'video'));
      appState.items = parsedV3;
      mergeMissingStarterCatalogIfNeeded();
      saveToLocalStorage();
    } else if (savedV2) {
      const legacyVideos = JSON.parse(savedV2).map(v => normalizeItem(v, 'video'));
      appState.items = legacyVideos;
      mergeMissingStarterCatalogIfNeeded();
      saveToLocalStorage();
    } else {
      appState.items = getFullStarterItems();
      localStorage.setItem(STORAGE_KEYS.CATALOG_MERGED, CATALOG_VERSION);
      saveToLocalStorage();
    }

    if (savedCatsV3) {
      appState.customCategories = JSON.parse(savedCatsV3);
    } else if (savedCatsV2) {
      const legacyCats = JSON.parse(savedCatsV2);
      appState.customCategories = Array.isArray(legacyCats)
        ? legacyCats.map(c => ({ ...c, pillar: c.pillar || 'growth' }))
        : [];
      saveToLocalStorage();
    }
  } catch (e) {
    console.error('LocalStorage load error:', e);
    appState.items = getFullStarterItems();
  }
}

async function seedStarterItemsIfEmpty(userId) {
  if (!db || !appState.user || !fsApi) return;
  try {
    const seededFlagRef = fsApi.doc(db, 'artifacts', appId, 'users', userId, 'meta', 'onboarding_v4');
    const itemsCol = getItemsCollectionRef(userId);
    const snap = await fsApi.getDocs(itemsCol);
    if (snap.empty) {
      for (const item of getFullStarterItems()) {
        const { id, ...payload } = item;
        await fsApi.addDoc(itemsCol, payload);
      }
      await fsApi.setDoc(seededFlagRef, { seeded: true, version: CATALOG_VERSION, seededAt: Date.now() });
    }
  } catch (e) {
    console.error('Error seeding starter items:', e);
  }
}

function handleBookEnrichmentSync(bookTarget, batchDone) {
  if (bookTarget && db && fsApi && appState.user && !bookTarget.id.startsWith('local-')) {
    fsApi.updateDoc(getItemDocRef(appState.userId, bookTarget.id), {
      olChecked: true,
      coverUrl: bookTarget.coverUrl || null,
      openLibraryKey: bookTarget.openLibraryKey || null,
      isbn: bookTarget.isbn || null,
      publishYear: bookTarget.publishYear || null,
      pageCount: bookTarget.pageCount || null,
      rating: bookTarget.rating || null
    }).catch(() => {});
  }
  if (batchDone) {
    saveToLocalStorage();
    hooks.onRender();
  }
}

function subscribeToUserCollections(userId) {
  if (!db || !fsApi || !appState.user) return;

  fsApi.onSnapshot(
    getItemsCollectionRef(userId),
    (snapshot) => {
      const list = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          ...normalizeItem(data, data.mediaType || 'video')
        });
      });
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      appState.items = list;
      hooks.onRender();
      enrichMissingBookCovers(handleBookEnrichmentSync);
    },
    (error) => console.error('Items listener error:', error)
  );

  const catsCol = fsApi.collection(db, 'artifacts', appId, 'users', userId, 'categories');
  fsApi.onSnapshot(
    catsCol,
    (snapshot) => {
      const cats = [];
      snapshot.forEach((docSnap) => {
        cats.push({ id: docSnap.id, pillar: 'growth', ...docSnap.data() });
      });
      cats.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      appState.customCategories = cats;
      hooks.onRender();
    },
    (error) => console.error('Categories listener error:', error)
  );
}

export async function initStorage() {
  try {
    if (typeof window.__firebase_config === 'undefined') {
      throw new Error('Standalone mode');
    }
    const [fbApp, fbAuth, fbFirestore] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js')
    ]);
    fsApi = fbFirestore;
    const firebaseConfig = JSON.parse(window.__firebase_config);
    const app = fbApp.initializeApp(firebaseConfig);
    auth = fbAuth.getAuth(app);
    db = fbFirestore.getFirestore(app);

    if (typeof window.__initial_auth_token !== 'undefined' && window.__initial_auth_token) {
      await fbAuth.signInWithCustomToken(auth, window.__initial_auth_token);
    } else {
      await fbAuth.signInAnonymously(auth);
    }

    fbAuth.onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      appState.user = user;
      appState.userId = user.uid;
      updateSyncUI(true, user.uid);
      await seedStarterItemsIfEmpty(user.uid);
      subscribeToUserCollections(user.uid);
    });
  } catch (_) {
    updateSyncUI(false, 'Browser LocalStorage');
    loadFromLocalStorage();
    hooks.onRender();
    enrichMissingBookCovers(handleBookEnrichmentSync);
  }
}

export async function persistItem(itemObj) {
  const normalized = normalizeItem(itemObj, itemObj.mediaType || 'video');
  if (db && fsApi && appState.user) {
    const docRef = await fsApi.addDoc(getItemsCollectionRef(appState.userId), normalized);
    return { id: docRef.id, ...normalized };
  }
  const created = { id: generateId('local'), ...normalized };
  appState.items.unshift(created);
  saveToLocalStorage();
  hooks.onRender();
  return created;
}

export async function updateItemById(itemId, patch) {
  const target = appState.items.find(it => it.id === itemId);
  if (!target) return null;

  const updated = normalizeItem({ ...target, ...patch, updatedAt: Date.now() }, patch.mediaType || target.mediaType);
  updated.id = itemId;

  if (db && fsApi && appState.user && !itemId.startsWith('local-')) {
    const { id, ...firestorePayload } = updated;
    await fsApi.updateDoc(getItemDocRef(appState.userId, itemId), firestorePayload);
  } else {
    const idx = appState.items.findIndex(it => it.id === itemId);
    if (idx !== -1) appState.items[idx] = updated;
    saveToLocalStorage();
    hooks.onRender();
  }
  return updated;
}

export async function deleteItemById(itemId) {
  if (db && fsApi && appState.user && !itemId.startsWith('local-')) {
    await fsApi.deleteDoc(getItemDocRef(appState.userId, itemId));
  } else {
    appState.items = appState.items.filter(it => it.id !== itemId);
    saveToLocalStorage();
    hooks.onRender();
  }
}

export async function persistCategory(catName, pillar = 'growth') {
  const cleanName = String(catName || '').trim();
  if (!cleanName) return;
  if (getAllCategoryNames().some(c => c.toLowerCase() === cleanName.toLowerCase())) return;

  if (db && fsApi && appState.user) {
    const catsCol = fsApi.collection(db, 'artifacts', appId, 'users', appState.userId, 'categories');
    await fsApi.addDoc(catsCol, { name: cleanName, pillar, createdAt: Date.now() });
  } else {
    appState.customCategories.push({ id: generateId('cat'), name: cleanName, pillar, createdAt: Date.now() });
    saveToLocalStorage();
    hooks.onRender();
  }
}

export async function deleteCustomCategoryById(catId, catName) {
  const affected = appState.items.filter(it => it.category === catName);
  for (const item of affected) {
    const fallbackCat = item.mediaType === 'remedy'
      ? 'Hair Remedies'
      : (item.mediaType === 'exercise' ? 'Gym Fitness' : 'Deep Focus');
    await updateItemById(item.id, { category: fallbackCat });
  }

  if (db && fsApi && appState.user && !catId.startsWith('cat-')) {
    const docRef = fsApi.doc(db, 'artifacts', appId, 'users', appState.userId, 'categories', catId);
    await fsApi.deleteDoc(docRef);
  } else {
    appState.customCategories = appState.customCategories.filter(c => c.id !== catId);
    saveToLocalStorage();
  }

  if (appState.activeCategory === catName) {
    appState.activeCategory = 'All';
  }
  hooks.onRender();
}

export function exportVaultJson() {
  const backupPayload = {
    app: 'ReelVault',
    schemaVersion: 4,
    catalogVersion: CATALOG_VERSION,
    exportedAt: new Date().toISOString(),
    customCategories: appState.customCategories,
    items: appState.items,
    // Keep 'videos' mirror for backwards compatibility with older exports
    videos: appState.items
  };
  const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reelvault-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Downloaded ReelVault JSON backup!', 'success');
}

export function importVaultJson(event, onSuccess) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      const list = Array.isArray(parsed?.items) ? parsed.items : parsed?.videos;
      if (!parsed || !Array.isArray(list)) {
        throw new Error('Invalid ReelVault backup structure');
      }

      if (Array.isArray(parsed.customCategories)) {
        for (const cat of parsed.customCategories) {
          if (cat?.name) await persistCategory(cat.name, cat.pillar || 'growth');
        }
      }

      const existingKeys = new Set(appState.items.map(v => `${v.mediaType}:${v.title.toLowerCase()}`));
      let importedCount = 0;

      for (const item of list) {
        const mType = item.mediaType || 'video';
        if (!item?.title || existingKeys.has(`${mType}:${item.title.toLowerCase()}`)) continue;
        await persistItem(normalizeItem(item, mType));
        existingKeys.add(`${mType}:${item.title.toLowerCase()}`);
        importedCount++;
      }

      if (onSuccess) onSuccess();
      enrichMissingBookCovers(handleBookEnrichmentSync);
      showToast(`Restored ${importedCount} new item${importedCount === 1 ? '' : 's'} from backup!`, 'success');
    } catch (_) {
      showToast('Invalid JSON backup file. Please check the file format.', 'error');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

export async function executeVaultReset() {
  const starters = getFullStarterItems();
  if (db && fsApi && appState.user) {
    for (const item of appState.items) {
      if (!item.id.startsWith('local-')) {
        await fsApi.deleteDoc(getItemDocRef(appState.userId, item.id));
      }
    }
    for (const item of starters) {
      const { id, ...payload } = item;
      await fsApi.addDoc(getItemsCollectionRef(appState.userId), payload);
    }
  } else {
    appState.items = starters;
    appState.customCategories = [];
    appState.activeCategory = 'All';
    localStorage.setItem(STORAGE_KEYS.CATALOG_MERGED, CATALOG_VERSION);
    saveToLocalStorage();
    hooks.onRender();
    enrichMissingBookCovers(handleBookEnrichmentSync);
  }
  const { videos, books, podcasts, remedies, exercises } = appState.starterPacks;
  showToast(
    `Restored ${videos.length} videos, ${books.length} books, ${podcasts.length} podcasts, ${remedies.length} remedies & ${exercises.length} exercises!`,
    'success'
  );
}
