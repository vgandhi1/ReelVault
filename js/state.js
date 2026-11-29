// ============================================================================
// Central App State, Static Catalog Loading & v4 Item Normalization
// ============================================================================
import { extractYouTubeId } from './utils.js';

export const CATALOG_VERSION = '2026.11-v5';

export const STORAGE_KEYS = {
  ITEMS_V4: 'reelvault_items_v4',
  LEGACY_ITEMS_V3: 'reelvault_items_v3',
  LEGACY_VIDEOS_V2: 'reelvault_videos_v2',
  CATS_V3: 'reelvault_categories_v3',
  LEGACY_CATS_V2: 'reelvault_categories_v2',
  API_KEY: 'reelvault_gemini_api_key',
  CATALOG_MERGED: 'reelvault_catalog_merged_version'
};

export const VALID_MEDIA_TYPES = ['video', 'book', 'podcast', 'remedy', 'exercise'];
export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const appState = {
  user: null,
  userId: null,
  items: [], // Unified array across video, book, podcast, remedy, exercise
  customCategories: [], // [{ id, name, pillar, createdAt }]
  activeMediaTab: 'video', // 'video' | 'book' | 'podcast' | 'remedy' | 'exercise' | 'routine' | 'all'
  activeCategory: 'All',
  statusFilter: 'all', // 'all' | 'todo' | 'in_progress' | 'done'
  sortBy: 'latest', // 'latest' | 'recent_used' | 'top_rated' | 'routine_first' | 'alpha'
  onlyRecent30d: false,
  onlyFavorites: false,
  studioMode: 'video', // 'video' | 'image' | 'text'
  uploadedMedia: {
    video: null,
    image: null
  },
  extractedDrafts: [],
  studioExpanded: true,
  activeModalItemId: null,
  editingItemId: null,
  editorMediaType: 'video',
  categoriesConfig: {
    pillars: {},
    defaultCategories: []
  },
  starterPacks: {
    videos: [],
    books: [],
    podcasts: [],
    remedies: [],
    exercises: []
  }
};

export async function loadStaticData() {
  const [catsRes, growthRes, remediesRes, exercisesRes] = await Promise.all([
    fetch(new URL('../data/categories.json', import.meta.url)),
    fetch(new URL('../data/starter-growth.json', import.meta.url)),
    fetch(new URL('../data/starter-remedies.json', import.meta.url)),
    fetch(new URL('../data/starter-exercises.json', import.meta.url))
  ]);

  const [catsData, growthData, remediesData, exercisesData] = await Promise.all([
    catsRes.json(),
    growthRes.json(),
    remediesRes.json(),
    exercisesRes.json()
  ]);

  appState.categoriesConfig = catsData;
  appState.starterPacks = {
    videos: growthData.videos || [],
    books: growthData.books || [],
    podcasts: growthData.podcasts || [],
    remedies: remediesData.remedies || [],
    exercises: exercisesData.exercises || []
  };
}

export function getPillarForMediaType(mediaType) {
  if (mediaType === 'remedy') return 'remedy';
  if (mediaType === 'exercise') return 'exercise';
  return 'growth';
}

export function getDefaultCategories() {
  return appState.categoriesConfig.defaultCategories || [];
}

export function getDefaultCategoryNames(pillar = null) {
  const list = getDefaultCategories();
  if (!pillar || pillar === 'all') return list.map(c => c.name);
  return list.filter(c => c.pillar === pillar).map(c => c.name);
}

export function getAllCategoryNames(pillar = null) {
  const defaults = getDefaultCategoryNames(pillar);
  const custom = appState.customCategories
    .filter(c => !pillar || pillar === 'all' || !c.pillar || c.pillar === 'all' || c.pillar === pillar)
    .map(c => c.name);
  return [...new Set([...defaults, ...custom])];
}

export function getCategoryMeta(catName) {
  const found = getDefaultCategories().find(c => c.name === catName);
  if (found) return found;
  return {
    name: catName || 'Custom',
    pillar: 'growth',
    icon: 'folder-heart',
    color: 'text-indigo-400',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    gradient: 'from-indigo-600/25 via-slate-900 to-[#161A26]'
  };
}

export function normalizeCategoryName(cat, mediaType = 'video') {
  if (!cat) {
    if (mediaType === 'remedy') return 'Hair Remedies';
    if (mediaType === 'exercise') return 'Gym Fitness';
    return 'Deep Focus';
  }
  if (cat === 'Articulate Thoughts') return 'Clear Thinking';
  return String(cat).trim();
}

export function getStatusMeta(mediaType, status) {
  const map = {
    video: {
      todo: { label: 'To Watch', cls: 'bg-[#090B10]/80 border-[#23293A] text-slate-300 hover:text-white' },
      in_progress: { label: 'Watching', cls: 'bg-rose-500/25 border-rose-400/50 text-rose-200' },
      done: { label: 'Watched ✓', cls: 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' }
    },
    book: {
      todo: { label: 'Want to Read', cls: 'bg-[#090B10]/80 border-[#23293A] text-slate-300 hover:text-white' },
      in_progress: { label: 'Reading', cls: 'bg-amber-500/25 border-amber-400/50 text-amber-200' },
      done: { label: 'Finished ✓', cls: 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' }
    },
    podcast: {
      todo: { label: 'To Listen', cls: 'bg-[#090B10]/80 border-[#23293A] text-slate-300 hover:text-white' },
      in_progress: { label: 'Listening', cls: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200' },
      done: { label: 'Listened ✓', cls: 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' }
    },
    remedy: {
      todo: { label: 'To Try', cls: 'bg-[#090B10]/80 border-[#23293A] text-slate-300 hover:text-white' },
      in_progress: { label: 'In Routine', cls: 'bg-teal-500/25 border-teal-400/50 text-teal-200' },
      done: { label: 'Tried ✓', cls: 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' }
    },
    exercise: {
      todo: { label: 'Saved', cls: 'bg-[#090B10]/80 border-[#23293A] text-slate-300 hover:text-white' },
      in_progress: { label: 'Active Routine', cls: 'bg-sky-500/25 border-sky-400/50 text-sky-200' },
      done: { label: 'Mastered ✓', cls: 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' }
    }
  };
  return map[mediaType]?.[status] || map.video.todo;
}

export function supportsInProgressStatus(mediaType) {
  return mediaType === 'book' || mediaType === 'remedy' || mediaType === 'exercise';
}

export function getDefaultItemImage(item) {
  if (!item) return '';
  if (item.imageUrl) return item.imageUrl;

  const text = `${item.title || ''} ${item.category || ''} ${(item.tags || []).join(' ')}`.toLowerCase();

  if (item.mediaType === 'remedy') {
    const isFace = item.remedyTarget === 'face' || /face|skin/i.test(item.category || '');
    if (isFace) {
      if (/aloe|cucumber|toner|mist|rosewater|ice|cool|gel/.test(text)) return './assets/images/diy-face-aloe.jpg';
      if (/turmeric|clay|kaolin|glow|rice flour|pore|bright/.test(text)) return './assets/images/diy-face-glow.jpg';
      return './assets/images/diy-face-honey.jpg';
    }
    if (/rinse|rice water|acv|vinegar|green tea|clarif/.test(text)) return './assets/images/diy-hair-rinse.jpg';
    if (/mask|methi|fenugreek|hibiscus|yogurt|condition/.test(text)) return './assets/images/diy-hair-mask.jpg';
    return './assets/images/diy-hair-oil.jpg';
  }

  if (item.mediaType === 'exercise') {
    const isScalp = item.exerciseDomain === 'hair_scalp' || /hair|scalp/i.test(item.category || '');
    return isScalp ? './assets/images/ex-hair-scalp.jpg' : './assets/images/ex-gym-fitness.jpg';
  }

  return '';
}

export function normalizeItem(raw, fallbackType = 'video') {
  const mediaType = VALID_MEDIA_TYPES.includes(raw.mediaType)
    ? raw.mediaType
    : (VALID_MEDIA_TYPES.includes(fallbackType) ? fallbackType : 'video');

  const pillar = raw.pillar || getPillarForMediaType(mediaType);
  const ytId = raw.youtubeId || extractYouTubeId(raw.youtubeUrl) || extractYouTubeId(raw.sourceUrl);

  const defaultChannel = {
    video: 'YouTube Creator',
    book: 'Unknown Author',
    podcast: 'Podcast Show',
    remedy: 'DIY Remedy Source',
    exercise: 'Training Coach'
  }[mediaType];

  const channel = raw.channel || raw.creator || raw.author || defaultChannel;
  let status = raw.status;
  if (!status) {
    status = raw.watched ? 'done' : 'todo';
  }
  if (!supportsInProgressStatus(mediaType) && status === 'in_progress') {
    status = 'todo';
  }

  const createdAt = raw.createdAt
    ? Number(raw.createdAt)
    : (raw.ageOffsetMs ? Date.now() - Number(raw.ageOffsetMs) : Date.now());

  const youtubeUrl = raw.youtubeUrl || (
    ytId
      ? `https://www.youtube.com/watch?v=${ytId}`
      : (mediaType === 'video' || mediaType === 'podcast' || mediaType === 'exercise'
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${raw.title || ''} ${channel}`)}`
        : '')
  );

  const base = {
    ...raw,
    mediaType,
    pillar,
    youtubeId: ytId || null,
    title: raw.title || 'Untitled',
    channel,
    category: normalizeCategoryName(raw.category, mediaType),
    summary: raw.summary || '',
    sourceReelTag: raw.sourceReelTag || 'Saved',
    sourceUrl: raw.sourceUrl || '',
    imageUrl: raw.imageUrl || '',
    youtubeUrl,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(Boolean) : [],
    status,
    watched: status === 'done' || Boolean(raw.watched),
    favorite: Boolean(raw.favorite),
    personalRating: Math.max(0, Math.min(5, Number(raw.personalRating) || 0)),
    personalNotes: raw.personalNotes || '',
    usageCount: Number(raw.usageCount) || 0,
    lastUsedAt: raw.lastUsedAt ? Number(raw.lastUsedAt) : null,
    createdAt,
    updatedAt: raw.updatedAt ? Number(raw.updatedAt) : createdAt
  };
  delete base.ageOffsetMs;

  if (mediaType === 'book') {
    return {
      ...base,
      coverUrl: raw.coverUrl || null,
      openLibraryKey: raw.openLibraryKey || null,
      isbn: raw.isbn || null,
      publishYear: raw.publishYear || null,
      pageCount: raw.pageCount || null,
      rating: raw.rating || null,
      olChecked: Boolean(raw.olChecked)
    };
  }

  if (mediaType === 'remedy') {
    const inferredTarget = raw.remedyTarget === 'face' || /face|skin/i.test(base.category)
      ? 'face'
      : 'hair';
    return {
      ...base,
      remedyTarget: inferredTarget,
      concerns: Array.isArray(raw.concerns) ? raw.concerns.filter(Boolean) : [],
      suitableFor: Array.isArray(raw.suitableFor) ? raw.suitableFor.filter(Boolean) : [],
      avoidIf: Array.isArray(raw.avoidIf) ? raw.avoidIf.filter(Boolean) : [],
      ingredients: Array.isArray(raw.ingredients)
        ? raw.ingredients.map(ing => (typeof ing === 'string' ? { amount: '', name: ing } : { amount: ing.amount || '', name: ing.name || '' })).filter(i => i.name)
        : [],
      steps: Array.isArray(raw.steps) ? raw.steps.filter(Boolean) : [],
      prepTimeMin: Number(raw.prepTimeMin) || 5,
      applicationTimeMin: Number(raw.applicationTimeMin) || 15,
      frequency: raw.frequency || '1–2x per week',
      bestTime: raw.bestTime || 'Evening',
      patchTestRequired: raw.patchTestRequired !== undefined ? Boolean(raw.patchTestRequired) : true,
      safetyNote: raw.safetyNote || 'Patch-test on inner wrist or behind the ear 24 hours before first full application.'
    };
  }

  if (mediaType === 'exercise') {
    const inferredDomain = raw.exerciseDomain === 'hair_scalp' || /hair|scalp/i.test(base.category)
      ? 'hair_scalp'
      : 'gym';
    return {
      ...base,
      exerciseDomain: inferredDomain,
      targetArea: raw.targetArea || (inferredDomain === 'hair_scalp' ? 'Scalp Circulation' : 'Full Body'),
      difficulty: ['beginner', 'intermediate', 'advanced'].includes(raw.difficulty) ? raw.difficulty : 'beginner',
      equipment: Array.isArray(raw.equipment) ? raw.equipment.filter(Boolean) : ['Bodyweight / None'],
      sets: Number(raw.sets) || 3,
      repsOrDuration: raw.repsOrDuration || (inferredDomain === 'hair_scalp' ? '4–5 mins' : '10–12 reps'),
      restSeconds: Number(raw.restSeconds) || 60,
      frequency: raw.frequency || (inferredDomain === 'hair_scalp' ? 'Daily' : '2x per week'),
      scheduleDays: Array.isArray(raw.scheduleDays) ? raw.scheduleDays.filter(d => WEEK_DAYS.includes(d)) : [],
      steps: Array.isArray(raw.steps) ? raw.steps.filter(Boolean) : [],
      formCues: Array.isArray(raw.formCues) ? raw.formCues.filter(Boolean) : [],
      cautionNote: raw.cautionNote || 'Focus on controlled form and stop immediately if you experience sharp pain or dizziness.'
    };
  }

  return base;
}

export function getFullStarterItems() {
  const { videos, books, podcasts, remedies, exercises } = appState.starterPacks;
  const combined = [...videos, ...books, ...podcasts, ...remedies, ...exercises];
  return combined.map((item, idx) => ({
    id: `local-seed-${item.mediaType}-${idx}`,
    ...normalizeItem(item, item.mediaType)
  }));
}

export function getStarterItemsByTypes(types = []) {
  const all = getFullStarterItems();
  if (!types.length) return all;
  return all.filter(it => types.includes(it.mediaType));
}
