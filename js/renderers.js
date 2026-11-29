// ============================================================================
// UI Renderers: Top Tabs, Pillar-Scoped Sidebar, Cards (5 Types), My Routine
// ============================================================================
import {
  appState,
  getDefaultCategories,
  getAllCategoryNames,
  getCategoryMeta,
  getDefaultItemImage,
  getPillarForMediaType,
  getStatusMeta,
  supportsInProgressStatus
} from './state.js';
import {
  escapeHtml,
  safeExternalUrl,
  extractYouTubeId,
  buildBookLinks,
  buildPodcastLinks,
  isWithinDays,
  formatRelativeDate,
  detectIrritants,
  renderStarsHtml
} from './utils.js';

export function renderAll() {
  renderTopMediaTabs();
  updateContextualLabels();
  renderNavigation();
  renderLibrary();
  if (window.lucide) window.lucide.createIcons();
}

export function renderTopMediaTabs() {
  const container = document.getElementById('top-media-tabs');
  if (!container) return;

  const counts = {
    video: appState.items.filter(i => i.mediaType === 'video').length,
    book: appState.items.filter(i => i.mediaType === 'book').length,
    podcast: appState.items.filter(i => i.mediaType === 'podcast').length,
    remedy: appState.items.filter(i => i.mediaType === 'remedy').length,
    exercise: appState.items.filter(i => i.mediaType === 'exercise').length,
    routine: appState.items.filter(i => i.status === 'in_progress').length,
    all: appState.items.length
  };

  const totalEl = document.getElementById('top-total-summary');
  if (totalEl) totalEl.textContent = `${counts.all} total saved`;

  const tabs = [
    { id: 'video', label: 'Videos', count: counts.video, icon: 'youtube', activeCls: 'bg-[#FF0033] text-white border-[#FF0033] shadow-lg shadow-rose-600/25', badgeCls: 'bg-black/25 text-white' },
    { id: 'book', label: 'Books', count: counts.book, icon: 'book-open', activeCls: 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20', badgeCls: 'bg-black/20 text-slate-950' },
    { id: 'podcast', label: 'Podcasts', count: counts.podcast, icon: 'headphones', activeCls: 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20', badgeCls: 'bg-black/20 text-slate-950' },
    { id: 'remedy', label: 'DIY Remedies', count: counts.remedy, icon: 'droplets', activeCls: 'bg-teal-500 text-slate-950 border-teal-400 shadow-lg shadow-teal-500/20', badgeCls: 'bg-black/20 text-slate-950' },
    { id: 'exercise', label: 'Exercises', count: counts.exercise, icon: 'dumbbell', activeCls: 'bg-sky-500 text-slate-950 border-sky-400 shadow-lg shadow-sky-500/20', badgeCls: 'bg-black/20 text-slate-950' },
    { id: 'routine', label: 'My Routine', count: counts.routine, icon: 'calendar-check', activeCls: 'bg-violet-600 text-white border-violet-500 shadow-lg shadow-violet-600/25', badgeCls: 'bg-black/25 text-white' },
    { id: 'all', label: 'All', count: counts.all, icon: 'layers', activeCls: 'bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-600/20', badgeCls: 'bg-black/25 text-white' }
  ];

  container.innerHTML = tabs.map(t => {
    const active = appState.activeMediaTab === t.id;
    return `
      <button type="button" data-action="select-media-tab" data-tab="${t.id}"
        class="shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${
          active
            ? t.activeCls
            : 'bg-[#11141D] text-slate-300 border-[#23293A] hover:bg-[#161A26] hover:text-white'
        }">
        <i data-lucide="${t.icon}" class="w-4 h-4"></i>
        <span>${t.label}</span>
        <span class="font-mono text-[11px] px-1.5 py-0.5 rounded-md ${active ? t.badgeCls : 'bg-[#090B10] text-slate-400'}">${t.count}</span>
      </button>
    `;
  }).join('');
}

export function renderStatusFilterButtons() {
  const tab = appState.activeMediaTab;
  const todoBtn = document.getElementById('status-todo');
  const inProgBtn = document.getElementById('status-in_progress');
  const doneBtn = document.getElementById('status-done');
  const statusBar = document.getElementById('status-filter-bar');
  if (!todoBtn || !inProgBtn || !doneBtn) return;

  if (statusBar) {
    statusBar.classList.toggle('hidden', tab === 'routine');
  }

  if (tab === 'book') {
    todoBtn.textContent = 'Want to Read';
    inProgBtn.textContent = 'Reading';
    doneBtn.textContent = 'Finished';
  } else if (tab === 'podcast') {
    todoBtn.textContent = 'To Listen';
    doneBtn.textContent = 'Listened';
  } else if (tab === 'remedy') {
    todoBtn.textContent = 'To Try';
    inProgBtn.textContent = 'In Routine';
    doneBtn.textContent = 'Tried';
  } else if (tab === 'exercise') {
    todoBtn.textContent = 'Saved';
    inProgBtn.textContent = 'Active';
    doneBtn.textContent = 'Mastered';
  } else if (tab === 'all') {
    todoBtn.textContent = 'Pending';
    inProgBtn.textContent = 'Active';
    doneBtn.textContent = 'Completed';
  } else {
    todoBtn.textContent = 'To Watch';
    doneBtn.textContent = 'Watched';
  }

  const showInProgress = tab === 'book' || tab === 'remedy' || tab === 'exercise' || tab === 'all';
  ['all', 'todo', 'in_progress', 'done'].forEach(s => {
    const btn = document.getElementById(`status-${s}`);
    if (!btn) return;
    const hiddenCls = s === 'in_progress' && !showInProgress ? 'hidden ' : '';
    const active = appState.statusFilter === s;
    btn.className = `${hiddenCls}status-btn px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
      active ? 'bg-[#161A26] text-white' : 'text-slate-400 hover:text-slate-200'
    }`;
  });

  // Update New 30d & Favorites filter chips
  const recentBtn = document.getElementById('filter-recent-btn');
  if (recentBtn) {
    recentBtn.className = `px-2.5 py-1.5 rounded-xl text-xs font-medium border transition flex items-center gap-1.5 ${
      appState.onlyRecent30d
        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
        : 'bg-[#11141D] border-[#23293A] text-slate-400 hover:text-slate-200'
    }`;
  }
  const favBtn = document.getElementById('filter-fav-btn');
  if (favBtn) {
    favBtn.className = `px-2.5 py-1.5 rounded-xl text-xs font-medium border transition flex items-center gap-1.5 ${
      appState.onlyFavorites
        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
        : 'bg-[#11141D] border-[#23293A] text-slate-400 hover:text-slate-200'
    }`;
  }
}

export function updateContextualLabels() {
  const tab = appState.activeMediaTab;
  const sampleLabel = document.getElementById('try-sample-label');
  const extractLabel = document.getElementById('extract-submit-label');
  const sidebarAddLabel = document.getElementById('sidebar-add-label');

  const config = {
    book: { sample: 'Try Sample Books', extract: 'Extract Books', add: 'Add Book' },
    podcast: { sample: 'Try Sample Podcasts', extract: 'Extract Podcasts', add: 'Add Podcast' },
    remedy: { sample: 'Try Sample DIY Reel', extract: 'Extract DIY Remedies', add: 'Add DIY Remedy' },
    exercise: { sample: 'Try Sample Workout', extract: 'Extract Exercises', add: 'Add Exercise' },
    routine: { sample: 'Try Sample DIY Reel', extract: 'Extract Items', add: 'Add Item to Vault' },
    all: { sample: 'Try Sample Reel', extract: 'Extract Items', add: 'Add Item to Vault' },
    video: { sample: 'Try Sample Reel', extract: 'Extract YouTube Videos', add: 'Add YouTube Link' }
  }[tab] || { sample: 'Try Sample Reel', extract: 'Extract Items', add: 'Add Item' };

  if (sampleLabel) sampleLabel.textContent = config.sample;
  if (extractLabel) {
    extractLabel.textContent = appState.studioMode === 'link' ? 'Fetch Video Link' : config.extract;
  }
  if (sidebarAddLabel) sidebarAddLabel.textContent = config.add;
  renderStatusFilterButtons();
}

function getScopedItemsForNav() {
  const tab = appState.activeMediaTab;
  if (tab === 'all') return appState.items;
  if (tab === 'routine') return appState.items.filter(i => i.status === 'in_progress');
  return appState.items.filter(i => i.mediaType === tab);
}

export function renderNavigation() {
  const desktopNav = document.getElementById('desktop-category-list');
  const mobilePills = document.getElementById('mobile-category-pills');
  const totalBadge = document.getElementById('vault-total-badge');
  if (!desktopNav || !mobilePills) return;

  const tab = appState.activeMediaTab;
  const scopedItems = getScopedItemsForNav();
  if (totalBadge) totalBadge.textContent = scopedItems.length;

  const isGrouped = tab === 'all' || tab === 'routine';
  const activePillar = isGrouped ? 'all' : getPillarForMediaType(tab);

  const defaults = getDefaultCategories();
  const buildCatEntry = (name, icon, color, customId = null, pillar = 'growth') => ({
    name,
    count: scopedItems.filter(v => v.category === name).length,
    icon,
    color,
    customId,
    pillar
  });

  const allFlatItems = [
    { name: 'All', count: scopedItems.length, icon: 'layers', color: 'text-indigo-400', customId: null, pillar: 'all' }
  ];

  let desktopHtml = '';
  const renderNavRow = (item) => {
    const active = appState.activeCategory === item.name;
    const iconColor = active ? 'text-white' : (item.color || 'text-indigo-400');
    return `
      <div data-action="select-category" data-category="${escapeHtml(item.name)}"
        class="group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium cursor-pointer transition ${
          active ? 'bg-indigo-600/20 text-white border border-indigo-500/30' : 'text-slate-400 hover:text-slate-200 hover:bg-[#161A26]'
        }">
        <div class="flex items-center gap-2.5 min-w-0">
          <i data-lucide="${escapeHtml(item.icon)}" class="w-4 h-4 shrink-0 ${iconColor}"></i>
          <span class="truncate">${escapeHtml(item.name)}</span>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-mono px-1.5 py-0.5 rounded-md ${active ? 'bg-indigo-500/30 text-indigo-200' : 'bg-[#090B10] text-slate-500'}">${item.count}</span>
          ${item.customId ? `
            <button type="button" data-action="delete-custom-category" data-cat-id="${escapeHtml(item.customId)}" data-cat-name="${escapeHtml(item.name)}"
              class="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 p-0.5 transition" title="Delete custom category">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  };

  desktopHtml += renderNavRow(allFlatItems[0]);

  if (isGrouped) {
    const pillarOrder = [
      { id: 'growth', label: 'Personal Growth' },
      { id: 'remedy', label: 'DIY Remedies' },
      { id: 'exercise', label: 'Exercises & Training' }
    ];
    for (const p of pillarOrder) {
      const pDefaults = defaults.filter(c => c.pillar === p.id).map(c => buildCatEntry(c.name, c.icon, c.color, null, p.id));
      const pCustoms = appState.customCategories
        .filter(c => (c.pillar || 'growth') === p.id)
        .map(c => buildCatEntry(c.name, 'folder-heart', 'text-indigo-400', c.id, p.id));
      const groupItems = [...pDefaults, ...pCustoms];
      if (!groupItems.length) continue;

      desktopHtml += `<div class="pt-3 pb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">${escapeHtml(p.label)}</div>`;
      for (const gi of groupItems) {
        desktopHtml += renderNavRow(gi);
        allFlatItems.push(gi);
      }
    }
  } else {
    const pDefaults = defaults
      .filter(c => c.pillar === activePillar)
      .map(c => buildCatEntry(c.name, c.icon, c.color, null, activePillar));
    const pCustoms = appState.customCategories
      .filter(c => !c.pillar || c.pillar === 'all' || c.pillar === activePillar)
      .map(c => buildCatEntry(c.name, 'folder-heart', 'text-indigo-400', c.id, c.pillar || activePillar));
    for (const gi of [...pDefaults, ...pCustoms]) {
      desktopHtml += renderNavRow(gi);
      allFlatItems.push(gi);
    }
  }

  desktopNav.innerHTML = desktopHtml;

  mobilePills.innerHTML = allFlatItems.map(item => {
    const active = appState.activeCategory === item.name;
    return `
      <button type="button" data-action="select-category" data-category="${escapeHtml(item.name)}"
        class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition flex items-center gap-1.5 ${
          active ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/25' : 'bg-[#11141D] border-[#23293A] text-slate-300 hover:border-slate-600'
        }">
        <span>${escapeHtml(item.name)}</span>
        <span class="font-mono text-[10px] opacity-80">(${item.count})</span>
      </button>
    `;
  }).join('');
}

function sortItems(list) {
  const copy = [...list];
  switch (appState.sortBy) {
    case 'recent_used':
      return copy.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0) || (b.createdAt || 0) - (a.createdAt || 0));
    case 'top_rated':
      return copy.sort((a, b) => (b.personalRating || 0) - (a.personalRating || 0) || Number(b.favorite) - Number(a.favorite) || (b.createdAt || 0) - (a.createdAt || 0));
    case 'routine_first': {
      const rank = { in_progress: 0, todo: 1, done: 2 };
      return copy.sort((a, b) => (rank[a.status] ?? 1) - (rank[b.status] ?? 1) || (b.createdAt || 0) - (a.createdAt || 0));
    }
    case 'alpha':
      return copy.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    case 'latest':
    default:
      return copy.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
}

export function renderLibrary() {
  const grid = document.getElementById('videos-grid');
  const routineContainer = document.getElementById('routine-view-container');
  const emptyState = document.getElementById('empty-library-state');
  const heading = document.getElementById('active-category-heading');
  const subtitle = document.getElementById('active-category-subtitle');
  const countPill = document.getElementById('filtered-count-pill');
  const disclaimerEl = document.getElementById('wellness-disclaimer');
  const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();

  if (!grid || !emptyState) return;

  const tab = appState.activeMediaTab;
  if (disclaimerEl) {
    const showDisclaimer = tab === 'remedy' || tab === 'exercise' || tab === 'routine';
    disclaimerEl.classList.toggle('hidden', !showDisclaimer);
  }
  renderCategoryVisualShowcase(tab);

  const tabHeadingMap = {
    video: 'All Saved Videos',
    book: 'All Saved Books',
    podcast: 'All Saved Podcasts',
    remedy: 'DIY Hair & Face Remedies',
    exercise: 'Gym & Hair/Scalp Exercises',
    routine: 'My Active Routine',
    all: 'All Saved Vault Items'
  };
  const tabSubtitleMap = {
    video: 'Curated YouTube talks extracted from your favorite Reels & shorts.',
    book: 'Book recommendations enriched with Open Library covers, ISBNs & library links.',
    podcast: 'High-signal podcast episodes & shows saved from clips and show notes.',
    remedy: 'Latest DIY hair care & facial skincare recipes with ingredients, prep timers & patch-test notes.',
    exercise: 'Strength/hypertrophy gym lifts and daily hair/scalp circulation exercises with sets, reps & form cues.',
    routine: 'Your active DIY remedies, gym workouts, scalp exercises, and currently reading books in one dashboard.',
    all: 'Your complete Personal Growth, DIY Remedies, and Fitness vault in one unified library.'
  };

  if (heading) {
    heading.textContent = appState.activeCategory === 'All'
      ? (tabHeadingMap[tab] || 'All Saved Items')
      : appState.activeCategory;
  }
  if (subtitle) {
    subtitle.textContent = tabSubtitleMap[tab] || tabSubtitleMap.all;
  }

  const matchesSearch = (v) => {
    if (!query) return true;
    const ingText = Array.isArray(v.ingredients) ? v.ingredients.map(i => `${i.amount} ${i.name}`).join(' ') : '';
    const tagsText = Array.isArray(v.tags) ? v.tags.join(' ') : '';
    const equipText = Array.isArray(v.equipment) ? v.equipment.join(' ') : '';
    const haystack = [
      v.title,
      v.channel,
      v.summary,
      v.category,
      v.sourceReelTag,
      v.isbn,
      v.targetArea,
      v.personalNotes,
      ingText,
      tagsText,
      equipText
    ].filter(Boolean).join(' ').toLowerCase();
    return haystack.includes(query);
  };

  // Dedicated Routine View
  if (tab === 'routine') {
    grid.classList.add('hidden');
    if (routineContainer) routineContainer.classList.remove('hidden');

    const activeItems = sortItems(
      appState.items.filter(v => {
        const isRoutine = v.status === 'in_progress';
        const matchesCat = appState.activeCategory === 'All' || v.category === appState.activeCategory;
        const matchesFav = !appState.onlyFavorites || v.favorite;
        const matchesRecent = !appState.onlyRecent30d || isWithinDays(v.createdAt, 30);
        return isRoutine && matchesCat && matchesFav && matchesRecent && matchesSearch(v);
      })
    );

    if (countPill) countPill.textContent = activeItems.length;

    if (activeItems.length === 0) {
      if (routineContainer) routineContainer.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    if (routineContainer) {
      routineContainer.innerHTML = renderRoutineDashboard(activeItems);
    }
    return;
  }

  // Standard Card Grid View
  grid.classList.remove('hidden');
  if (routineContainer) {
    routineContainer.classList.add('hidden');
    routineContainer.innerHTML = '';
  }

  const filtered = sortItems(
    appState.items.filter(v => {
      const matchesTab = tab === 'all' || v.mediaType === tab;
      const matchesCat = appState.activeCategory === 'All' || v.category === appState.activeCategory;
      const matchesStatus = appState.statusFilter === 'all' || v.status === appState.statusFilter;
      const matchesRecent = !appState.onlyRecent30d || isWithinDays(v.createdAt, 30);
      const matchesFav = !appState.onlyFavorites || v.favorite;
      return matchesTab && matchesCat && matchesStatus && matchesRecent && matchesFav && matchesSearch(v);
    })
  );

  if (countPill) countPill.textContent = filtered.length;

  if (filtered.length === 0) {
    grid.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  grid.innerHTML = filtered.map(item => {
    const pillarCats = getAllCategoryNames(getPillarForMediaType(item.mediaType));
    if (item.mediaType === 'book') return renderBookCard(item, pillarCats);
    if (item.mediaType === 'podcast') return renderPodcastCard(item, pillarCats);
    if (item.mediaType === 'remedy') return renderRemedyCard(item, pillarCats);
    if (item.mediaType === 'exercise') return renderExerciseCard(item, pillarCats);
    return renderVideoCard(item, pillarCats);
  }).join('');
}

function buildCategoryOptions(cats, current) {
  return [...new Set([...cats, current])]
    .map(c => `<option value="${escapeHtml(c)}" ${c === current ? 'selected' : ''}>${escapeHtml(c)}</option>`)
    .join('');
}

function renderCardTopControls(item, statusButtonHtml) {
  return `
    <div class="flex items-center gap-1">
      <button type="button" data-action="toggle-favorite" data-id="${escapeHtml(item.id)}"
        class="p-1.5 rounded-lg border backdrop-blur-md transition ${
          item.favorite
            ? 'bg-amber-500/25 border-amber-400/50 text-amber-300'
            : 'bg-[#090B10]/75 border-[#23293A] text-slate-400 hover:text-amber-300'
        }" title="${item.favorite ? 'Remove Favorite' : 'Mark Favorite'}">
        <i data-lucide="star" class="w-3.5 h-3.5 ${item.favorite ? 'fill-current' : ''}"></i>
      </button>
      ${statusButtonHtml}
      <button type="button" data-action="open-editor" data-id="${escapeHtml(item.id)}"
        class="p-1.5 rounded-lg bg-[#090B10]/75 border border-[#23293A] backdrop-blur-md text-slate-300 hover:text-indigo-300 transition" title="Edit & Personal Notes">
        <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
      </button>
      <button type="button" data-action="delete-item" data-id="${escapeHtml(item.id)}"
        class="p-1.5 rounded-lg bg-[#090B10]/75 border border-[#23293A] backdrop-blur-md text-slate-300 hover:text-rose-400 transition" title="Delete item">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </div>
  `;
}

function renderVideoCard(video, pillarCats) {
  const meta = getCategoryMeta(video.category);
  const catOptions = buildCategoryOptions(pillarCats, video.category);
  const ytId = video.youtubeId || extractYouTubeId(video.youtubeUrl);
  const thumbUrl = ytId ? `https://i.ytimg.com/vi/${escapeHtml(ytId)}/hqdefault.jpg` : '';
  const isDone = video.status === 'done' || video.watched;

  const statusBtn = `
    <button type="button" data-action="cycle-status" data-id="${escapeHtml(video.id)}"
      class="p-1.5 rounded-lg border backdrop-blur-md transition ${isDone ? 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200' : 'bg-[#090B10]/75 border-[#23293A] text-slate-300 hover:text-white'}"
      title="${isDone ? 'Watched' : 'Mark as Watched'}">
      <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
    </button>
  `;

  return `
    <article class="group rounded-2xl bg-[#11141D] border ${isDone ? 'border-emerald-500/30 opacity-90' : 'border-[#23293A] hover:border-slate-700'} overflow-hidden flex flex-col justify-between transition duration-200 shadow-lg">
      <div>
        <div class="relative h-44 bg-gradient-to-br ${meta.gradient} overflow-hidden border-b border-[#23293A]/70">
          <div data-action="open-player" data-id="${escapeHtml(video.id)}" class="absolute inset-0 cursor-pointer">
            ${thumbUrl ? `
              <img src="${thumbUrl}" alt="${escapeHtml(video.title)}" loading="lazy" onerror="this.style.display='none'"
                class="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition duration-300" />
              <div class="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/35 to-black/30"></div>
            ` : `
              <div class="absolute inset-0 flex items-center justify-center opacity-25">
                <i data-lucide="${meta.icon}" class="w-16 h-16 text-white"></i>
              </div>
            `}
            <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div class="w-12 h-12 rounded-full bg-[#FF0033]/90 group-hover:bg-[#FF0033] text-white flex items-center justify-center shadow-xl shadow-black/50 group-hover:scale-110 transition">
                <svg class="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              </div>
            </div>
          </div>

          <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
            <span class="pointer-events-auto inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/75 ${meta.badge}">
              <i data-lucide="${meta.icon}" class="w-3 h-3"></i>
              <span>${escapeHtml(video.category)}</span>
            </span>
            <div class="pointer-events-auto">${renderCardTopControls(video, statusBtn)}</div>
          </div>

          <div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] z-10 pointer-events-none">
            <span class="font-semibold text-white flex items-center gap-1.5 truncate drop-shadow">
              <i data-lucide="tv" class="w-3.5 h-3.5 text-[#FF0033] shrink-0"></i>
              <span class="truncate">${escapeHtml(video.channel)}</span>
            </span>
            ${video.sourceReelTag ? `
              <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-[#090B10]/85 text-slate-300 border border-[#23293A] truncate max-w-[145px]">
                #${escapeHtml(video.sourceReelTag)}
              </span>
            ` : ''}
          </div>
        </div>

        <div class="p-4 sm:p-5 space-y-2">
          <h3 data-action="open-player" data-id="${escapeHtml(video.id)}" class="text-base font-bold text-white leading-snug group-hover:text-indigo-200 transition cursor-pointer">
            ${escapeHtml(video.title)}
          </h3>
          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-3">${escapeHtml(video.summary)}</p>
          ${video.personalNotes ? `<p class="text-[11px] text-indigo-300/90 bg-indigo-500/10 border border-indigo-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">Note: ${escapeHtml(video.personalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-3.5 bg-[#0D1017] border-t border-[#23293A] flex items-center justify-between gap-2">
        <select data-action="change-item-category" data-id="${escapeHtml(video.id)}" aria-label="Move category" class="max-w-[130px] rounded-lg bg-[#161A26] border border-[#23293A] text-xs text-slate-300 px-2.5 py-1.5 outline-none focus:border-indigo-500 cursor-pointer">
          ${catOptions}
        </select>

        <div class="flex items-center gap-1.5">
          <button type="button" data-action="open-player" data-id="${escapeHtml(video.id)}" class="px-3 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition">
            <i data-lucide="play" class="w-3 h-3 text-indigo-400"></i>
            <span>Preview</span>
          </button>
          <a href="${safeExternalUrl(video.youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-[#FF0033] hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-600/20 flex items-center gap-1 transition">
            <span>YT</span>
            <i data-lucide="external-link" class="w-3 h-3"></i>
          </a>
        </div>
      </div>
    </article>
  `;
}

function renderBookCard(book, pillarCats) {
  const meta = getCategoryMeta(book.category);
  const catOptions = buildCategoryOptions(pillarCats, book.category);
  const links = buildBookLinks(book);
  const coverUrl = book.coverUrl ? safeExternalUrl(book.coverUrl) : '';
  const st = getStatusMeta('book', book.status);

  const statusBtn = `
    <button type="button" data-action="cycle-status" data-id="${escapeHtml(book.id)}"
      class="px-2 py-1 rounded-lg border text-[10px] font-semibold backdrop-blur-md transition ${st.cls}" title="Click to cycle status">
      ${st.label}
    </button>
  `;

  return `
    <article class="group rounded-2xl bg-[#11141D] border ${book.status === 'done' ? 'border-emerald-500/30 opacity-90' : 'border-[#23293A] hover:border-amber-500/40'} overflow-hidden flex flex-col justify-between transition duration-200 shadow-lg">
      <div>
        <div class="relative h-44 bg-gradient-to-br ${meta.gradient} overflow-hidden border-b border-[#23293A]/70 flex items-center justify-center p-4">
          <div data-action="open-book" data-id="${escapeHtml(book.id)}" class="absolute inset-0 cursor-pointer flex items-center justify-center p-4">
            ${coverUrl ? `
              <img src="${coverUrl}" alt="" aria-hidden="true" class="absolute inset-0 w-full h-full object-cover opacity-20 blur-xl scale-125" />
              <img src="${coverUrl}" alt="${escapeHtml(book.title)}" loading="lazy" onerror="this.style.display='none'" class="relative z-10 h-36 w-auto rounded-md object-cover book-spine-shadow group-hover:scale-105 transition duration-300" />
            ` : `
              <div class="relative z-10 h-32 w-24 rounded-md bg-gradient-to-br from-amber-900/60 via-[#161A26] to-[#090B10] border border-amber-500/30 p-2 flex flex-col justify-between book-spine-shadow">
                <span class="text-[9px] uppercase tracking-wider text-amber-400 font-semibold">Book</span>
                <span class="text-[11px] font-bold text-white leading-tight line-clamp-3">${escapeHtml(book.title)}</span>
                <span class="text-[9px] text-slate-400 truncate">${escapeHtml(book.channel)}</span>
              </div>
            `}
            <div class="absolute inset-0 bg-gradient-to-t from-[#090B10]/85 via-transparent to-black/25 pointer-events-none"></div>
          </div>

          <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-20 pointer-events-none">
            <span class="pointer-events-auto inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/75 ${meta.badge}">
              <i data-lucide="${meta.icon}" class="w-3 h-3"></i>
              <span>${escapeHtml(book.category)}</span>
            </span>
            <div class="pointer-events-auto">${renderCardTopControls(book, statusBtn)}</div>
          </div>

          <div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] z-20 pointer-events-none">
            <span class="font-semibold text-amber-300 flex items-center gap-1.5 truncate drop-shadow">
              <i data-lucide="book-open" class="w-3.5 h-3.5 shrink-0"></i>
              <span class="truncate">${escapeHtml(book.channel)}</span>
            </span>
            ${book.publishYear ? `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-[#090B10]/85 text-slate-300 border border-[#23293A]">${escapeHtml(book.publishYear)}</span>` : ''}
          </div>
        </div>

        <div class="p-4 sm:p-5 space-y-2">
          <h3 data-action="open-book" data-id="${escapeHtml(book.id)}" class="text-base font-bold text-white leading-snug group-hover:text-amber-300 transition cursor-pointer">
            ${escapeHtml(book.title)}
          </h3>
          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-3">${escapeHtml(book.summary)}</p>
          ${book.personalNotes ? `<p class="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">Note: ${escapeHtml(book.personalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-3.5 bg-[#0D1017] border-t border-[#23293A] flex items-center justify-between gap-2">
        <select data-action="change-item-category" data-id="${escapeHtml(book.id)}" aria-label="Move category" class="max-w-[130px] rounded-lg bg-[#161A26] border border-[#23293A] text-xs text-slate-300 px-2.5 py-1.5 outline-none focus:border-amber-500 cursor-pointer">
          ${catOptions}
        </select>

        <div class="flex items-center gap-1.5">
          <button type="button" data-action="open-book" data-id="${escapeHtml(book.id)}" class="px-3 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition">
            <i data-lucide="book-open" class="w-3 h-3 text-amber-400"></i>
            <span>Details</span>
          </button>
          <a href="${links.openLibrary}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1 transition">
            <span>Library</span>
            <i data-lucide="external-link" class="w-3 h-3"></i>
          </a>
        </div>
      </div>
    </article>
  `;
}

function renderPodcastCard(pod, pillarCats) {
  const meta = getCategoryMeta(pod.category);
  const catOptions = buildCategoryOptions(pillarCats, pod.category);
  const ytId = pod.youtubeId || extractYouTubeId(pod.youtubeUrl);
  const thumbUrl = ytId ? `https://i.ytimg.com/vi/${escapeHtml(ytId)}/hqdefault.jpg` : '';
  const links = buildPodcastLinks(pod);
  const st = getStatusMeta('podcast', pod.status);

  const statusBtn = `
    <button type="button" data-action="cycle-status" data-id="${escapeHtml(pod.id)}"
      class="px-2 py-1 rounded-lg border text-[10px] font-semibold backdrop-blur-md transition ${st.cls}" title="Toggle Listened">
      ${st.label}
    </button>
  `;

  return `
    <article class="group rounded-2xl bg-[#11141D] border ${pod.status === 'done' ? 'border-emerald-500/30 opacity-90' : 'border-[#23293A] hover:border-emerald-500/40'} overflow-hidden flex flex-col justify-between transition duration-200 shadow-lg">
      <div>
        <div class="relative h-44 bg-gradient-to-br ${meta.gradient} overflow-hidden border-b border-[#23293A]/70">
          <div data-action="open-player" data-id="${escapeHtml(pod.id)}" class="absolute inset-0 cursor-pointer">
            ${thumbUrl ? `
              <img src="${thumbUrl}" alt="${escapeHtml(pod.title)}" loading="lazy" onerror="this.style.display='none'" class="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition duration-300" />
              <div class="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/35 to-black/30"></div>
            ` : `
              <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-950/60 via-[#161A26] to-[#090B10]">
                <div class="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <i data-lucide="headphones" class="w-7 h-7"></i>
                </div>
                <span class="text-[11px] font-mono text-emerald-300/80">Podcast Episode</span>
              </div>
            `}
          </div>

          <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
            <span class="pointer-events-auto inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/75 ${meta.badge}">
              <i data-lucide="${meta.icon}" class="w-3 h-3"></i>
              <span>${escapeHtml(pod.category)}</span>
            </span>
            <div class="pointer-events-auto">${renderCardTopControls(pod, statusBtn)}</div>
          </div>

          <div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] z-10 pointer-events-none">
            <span class="font-semibold text-emerald-300 flex items-center gap-1.5 truncate drop-shadow">
              <i data-lucide="mic" class="w-3.5 h-3.5 shrink-0"></i>
              <span class="truncate">${escapeHtml(pod.channel)}</span>
            </span>
            ${pod.sourceReelTag ? `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-[#090B10]/85 text-slate-300 border border-[#23293A] truncate max-w-[145px]">#${escapeHtml(pod.sourceReelTag)}</span>` : ''}
          </div>
        </div>

        <div class="p-4 sm:p-5 space-y-2">
          <h3 data-action="open-player" data-id="${escapeHtml(pod.id)}" class="text-base font-bold text-white leading-snug group-hover:text-emerald-300 transition cursor-pointer">
            ${escapeHtml(pod.title)}
          </h3>
          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-3">${escapeHtml(pod.summary)}</p>
          ${pod.personalNotes ? `<p class="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">Note: ${escapeHtml(pod.personalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-3.5 bg-[#0D1017] border-t border-[#23293A] flex items-center justify-between gap-2">
        <select data-action="change-item-category" data-id="${escapeHtml(pod.id)}" aria-label="Move category" class="max-w-[125px] rounded-lg bg-[#161A26] border border-[#23293A] text-xs text-slate-300 px-2 py-1.5 outline-none focus:border-emerald-500 cursor-pointer">
          ${catOptions}
        </select>

        <div class="flex items-center gap-1.5">
          ${ytId ? `
            <button type="button" data-action="open-player" data-id="${escapeHtml(pod.id)}" class="px-2.5 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold flex items-center gap-1 transition">
              <i data-lucide="play" class="w-3 h-3 text-emerald-400"></i>
              <span>Play</span>
            </button>
          ` : ''}
          <a href="${links.spotify}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1 transition">
            <span>Spotify</span>
            <i data-lucide="external-link" class="w-3 h-3"></i>
          </a>
          <a href="${links.apple}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold transition">
            Apple ↗
          </a>
        </div>
      </div>
    </article>
  `;
}

function renderCategoryVisualShowcase(tab) {
  const showcase = document.getElementById('category-visual-showcase');
  if (!showcase) return;

  if (tab !== 'remedy' && tab !== 'exercise') {
    showcase.classList.add('hidden');
    showcase.innerHTML = '';
    return;
  }

  const pillar = tab === 'remedy' ? 'remedy' : 'exercise';
  const cats = getDefaultCategories().filter(c => c.pillar === pillar && c.image);
  if (!cats.length) {
    showcase.classList.add('hidden');
    return;
  }

  showcase.classList.remove('hidden');
  const scopedItems = appState.items.filter(i => i.mediaType === tab);

  showcase.innerHTML = cats.map(cat => {
    const isActive = appState.activeCategory === cat.name;
    const count = scopedItems.filter(i => i.category === cat.name).length;
    const activeRoutineCount = scopedItems.filter(i => i.category === cat.name && i.status === 'in_progress').length;
    const isWarm = cat.name === 'Face & Skin';
    const isScalp = cat.name === 'Hair & Scalp Exercises';

    const ringCls = isActive
      ? (isWarm ? 'border-pink-400/80 ring-2 ring-pink-500/30' : (isScalp ? 'border-violet-400/80 ring-2 ring-violet-500/30' : (tab === 'remedy' ? 'border-teal-400/80 ring-2 ring-teal-500/30' : 'border-sky-400/80 ring-2 ring-sky-500/30')))
      : 'border-[#23293A] hover:border-slate-500/70';

    const accentSvg = tab === 'remedy'
      ? `
        <svg class="absolute right-4 top-3 w-16 h-16 opacity-60 pointer-events-none" viewBox="0 0 64 64" fill="none">
          <circle class="rv-droplet" cx="46" cy="40" r="3.5" fill="${isWarm ? '#F472B6' : '#2DD4BF'}" />
          <circle class="rv-droplet rv-droplet-delay-1" cx="30" cy="48" r="2.2" fill="${isWarm ? '#FBBF24' : '#5EEAD4'}" />
          <circle class="rv-droplet rv-droplet-delay-2" cx="54" cy="52" r="2.6" fill="${isWarm ? '#F9A8D4' : '#34D399'}" />
        </svg>
      `
      : `
        <svg class="absolute right-4 top-3 w-16 h-16 opacity-55 pointer-events-none" viewBox="0 0 64 64" fill="none">
          <circle class="rv-breathe" cx="42" cy="30" r="14" stroke="${isScalp ? '#A78BFA' : '#38BDF8'}" stroke-width="1.5" stroke-dasharray="4 4" />
          <circle class="rv-breathe" cx="42" cy="30" r="7" stroke="${isScalp ? '#C4B5FD' : '#7DD3FC'}" stroke-width="1.5" />
        </svg>
      `;

    return `
      <button type="button" data-action="select-category" data-category="${escapeHtml(cat.name)}" data-toggle="true"
        class="group rv-shimmer relative h-36 sm:h-40 rounded-2xl overflow-hidden border text-left transition duration-300 shadow-xl ${ringCls}">
        <img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.name)}" loading="lazy"
          class="rv-hero-img absolute inset-0 w-full h-full object-cover opacity-75 group-hover:opacity-90 transition duration-500" />
        <div class="absolute inset-0 bg-gradient-to-r from-[#090B10]/95 via-[#090B10]/65 to-transparent"></div>
        <div class="absolute inset-0 bg-gradient-to-t from-[#090B10]/90 via-transparent to-black/20"></div>
        ${accentSvg}
        <div class="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-between">
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/70 ${cat.badge}">
              <i data-lucide="${escapeHtml(cat.icon)}" class="w-3.5 h-3.5"></i>
              <span>${escapeHtml(cat.name)}</span>
            </span>
            <span class="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#090B10]/80 border border-[#23293A] text-slate-200 backdrop-blur-md">
              ${isActive ? 'Filtered • ' : ''}${count} saved
            </span>
          </div>
          <div class="space-y-1 max-w-[82%]">
            <p class="text-xs sm:text-sm font-semibold text-white leading-snug drop-shadow">${escapeHtml(cat.tagline || '')}</p>
            <div class="flex items-center gap-2 text-[11px] text-slate-300">
              ${activeRoutineCount > 0 ? `
                <span class="inline-flex items-center gap-1.5 ${isWarm ? 'text-pink-300' : (isScalp ? 'text-violet-300' : (tab === 'remedy' ? 'text-teal-300' : 'text-sky-300'))} font-medium">
                  <span class="rv-live-dot"></span>
                  <span>${activeRoutineCount} active in routine</span>
                </span>
              ` : `<span class="text-slate-400">Click to filter ${escapeHtml(cat.name)}</span>`}
            </div>
          </div>
        </div>
      </button>
    `;
  }).join('');
}

function renderRemedyCard(rem, pillarCats) {
  const isFace = rem.remedyTarget === 'face';
  const meta = getCategoryMeta(rem.category);
  const catOptions = buildCategoryOptions(pillarCats, rem.category);
  const st = getStatusMeta('remedy', rem.status);
  const irritants = detectIrritants(rem);
  const previewIngs = (rem.ingredients || []).slice(0, 3);
  const extraIngCount = Math.max(0, (rem.ingredients?.length || 0) - 3);
  const isNew = isWithinDays(rem.createdAt, 30);
  const coverSrc = rem.imageUrl ? safeExternalUrl(rem.imageUrl) : getDefaultItemImage(rem);
  const isInRoutine = rem.status === 'in_progress';

  const statusBtn = `
    <button type="button" data-action="cycle-status" data-id="${escapeHtml(rem.id)}"
      class="px-2 py-1 rounded-lg border text-[10px] font-semibold backdrop-blur-md transition inline-flex items-center gap-1.5 ${st.cls}" title="Click to cycle status">
      ${isInRoutine ? `<span class="rv-live-dot ${isFace ? 'text-pink-300' : 'text-teal-300'}"></span>` : ''}
      <span>${st.label}</span>
    </button>
  `;

  return `
    <article class="group rv-card-animate rounded-2xl bg-[#11141D] border ${
      isInRoutine
        ? (isFace ? 'border-pink-500/45' : 'border-teal-500/45')
        : 'border-[#23293A] hover:border-teal-500/40'
    } overflow-hidden flex flex-col justify-between transition duration-200 shadow-lg">
      <div>
        <div class="relative rv-shimmer h-44 bg-gradient-to-br ${
          isFace ? 'from-pink-900/40 via-[#161A26] to-[#11141D]' : 'from-teal-900/40 via-[#161A26] to-[#11141D]'
        } overflow-hidden border-b border-[#23293A]/70">
          <div data-action="open-remedy" data-id="${escapeHtml(rem.id)}" class="absolute inset-0 cursor-pointer">
            ${coverSrc ? `
              <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(rem.title)}" loading="lazy" onerror="this.style.display='none'"
                class="rv-card-img w-full h-full object-cover opacity-85 group-hover:opacity-100" />
            ` : ''}
            <div class="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/45 to-black/30"></div>
            <svg class="absolute right-3 bottom-9 w-12 h-12 opacity-65 pointer-events-none" viewBox="0 0 48 48" fill="none">
              <circle class="rv-droplet" cx="30" cy="32" r="2.6" fill="${isFace ? '#F472B6' : '#2DD4BF'}" />
              <circle class="rv-droplet rv-droplet-delay-1" cx="18" cy="36" r="1.8" fill="${isFace ? '#FBBF24' : '#5EEAD4'}" />
            </svg>
          </div>

          <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
            <div class="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/75 ${meta.badge}">
                <i data-lucide="${isFace ? 'sparkles' : 'droplets'}" class="w-3 h-3"></i>
                <span>${isFace ? 'Face & Skin' : 'Hair DIY'}</span>
              </span>
              ${isNew ? '<span class="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 backdrop-blur-md">Latest</span>' : ''}
            </div>
            <div class="pointer-events-auto">${renderCardTopControls(rem, statusBtn)}</div>
          </div>

          <div data-action="open-remedy" data-id="${escapeHtml(rem.id)}" class="absolute bottom-2.5 left-3.5 right-3.5 z-10 cursor-pointer space-y-1">
            <h3 class="text-base font-bold text-white leading-snug drop-shadow group-hover:${isFace ? 'text-pink-200' : 'text-teal-200'} transition line-clamp-2">
              ${escapeHtml(rem.title)}
            </h3>
            <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-200/90">
              <span class="inline-flex items-center gap-1"><i data-lucide="repeat" class="w-3 h-3 ${isFace ? 'text-pink-400' : 'text-teal-400'}"></i>${escapeHtml(rem.frequency)}</span>
              <span class="text-slate-500">•</span>
              <span class="inline-flex items-center gap-1"><i data-lucide="timer" class="w-3 h-3 text-slate-300"></i>${rem.prepTimeMin}m prep / ${rem.applicationTimeMin}m apply</span>
            </div>
          </div>
        </div>

        <div class="p-4 sm:p-5 space-y-3">
          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">${escapeHtml(rem.summary)}</p>

          ${previewIngs.length ? `
            <div class="flex flex-wrap gap-1.5">
              ${previewIngs.map(ing => `
                <span class="text-[11px] px-2 py-0.5 rounded-lg bg-[#090B10] border border-[#23293A] text-slate-300">
                  ${ing.amount ? `<strong class="${isFace ? 'text-pink-300' : 'text-teal-300'}">${escapeHtml(ing.amount)}</strong> ` : ''}${escapeHtml(ing.name)}
                </span>
              `).join('')}
              ${extraIngCount > 0 ? `<span class="text-[11px] px-2 py-0.5 rounded-lg bg-[#161A26] text-slate-400">+${extraIngCount} more</span>` : ''}
            </div>
          ` : ''}

          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div class="flex flex-wrap items-center gap-1.5">
              ${rem.patchTestRequired ? `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-300">
                  <i data-lucide="shield-alert" class="w-3 h-3"></i> Patch-test
                </span>
              ` : ''}
              ${irritants.slice(0, 1).map(ir => `
                <span class="px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/25 text-rose-300">${escapeHtml(ir)}</span>
              `).join('')}
            </div>
            <div class="text-xs">${renderStarsHtml(rem.personalRating)}</div>
          </div>

          ${rem.personalNotes ? `<p class="text-[11px] text-teal-300/90 bg-teal-500/10 border border-teal-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">Note: ${escapeHtml(rem.personalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-3.5 bg-[#0D1017] border-t border-[#23293A] flex items-center justify-between gap-2">
        <select data-action="change-item-category" data-id="${escapeHtml(rem.id)}" aria-label="Move category" class="max-w-[130px] rounded-lg bg-[#161A26] border border-[#23293A] text-xs text-slate-300 px-2 py-1.5 outline-none focus:border-teal-500 cursor-pointer">
          ${catOptions}
        </select>

        <div class="flex items-center gap-1.5">
          <button type="button" data-action="log-usage" data-id="${escapeHtml(rem.id)}"
            class="px-2.5 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold flex items-center gap-1 transition" title="Log used today">
            <i data-lucide="check" class="w-3 h-3 text-emerald-400"></i>
            <span>${rem.usageCount > 0 ? `Used (${rem.usageCount})` : 'Tried'}</span>
          </button>
          <button type="button" data-action="open-remedy" data-id="${escapeHtml(rem.id)}"
            class="px-3 py-1.5 rounded-xl ${isFace ? 'bg-pink-500 hover:bg-pink-400' : 'bg-teal-500 hover:bg-teal-400'} text-slate-950 text-xs font-semibold flex items-center gap-1 transition">
            <span>Recipe</span>
            <i data-lucide="book-open-check" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderExerciseCard(ex, pillarCats) {
  const isScalp = ex.exerciseDomain === 'hair_scalp';
  const meta = getCategoryMeta(ex.category);
  const catOptions = buildCategoryOptions(pillarCats, ex.category);
  const st = getStatusMeta('exercise', ex.status);
  const ytId = ex.youtubeId || extractYouTubeId(ex.youtubeUrl);
  const coverSrc = ex.imageUrl ? safeExternalUrl(ex.imageUrl) : getDefaultItemImage(ex);
  const isActiveRoutine = ex.status === 'in_progress';

  const diffColors = {
    beginner: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
    intermediate: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    advanced: 'bg-rose-500/20 text-rose-200 border-rose-500/40'
  };

  const statusBtn = `
    <button type="button" data-action="cycle-status" data-id="${escapeHtml(ex.id)}"
      class="px-2 py-1 rounded-lg border text-[10px] font-semibold backdrop-blur-md transition inline-flex items-center gap-1.5 ${st.cls}" title="Click to cycle status">
      ${isActiveRoutine ? `<span class="rv-live-dot ${isScalp ? 'text-violet-300' : 'text-sky-300'}"></span>` : ''}
      <span>${st.label}</span>
    </button>
  `;

  return `
    <article class="group rv-card-animate rounded-2xl bg-[#11141D] border ${
      isActiveRoutine
        ? (isScalp ? 'border-violet-500/45' : 'border-sky-500/45')
        : 'border-[#23293A] hover:border-sky-500/40'
    } overflow-hidden flex flex-col justify-between transition duration-200 shadow-lg">
      <div>
        <div class="relative rv-shimmer h-44 bg-gradient-to-br ${
          isScalp ? 'from-violet-900/40 via-[#161A26] to-[#11141D]' : 'from-sky-900/40 via-[#161A26] to-[#11141D]'
        } overflow-hidden border-b border-[#23293A]/70">
          <div data-action="open-exercise" data-id="${escapeHtml(ex.id)}" class="absolute inset-0 cursor-pointer">
            ${coverSrc ? `
              <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(ex.title)}" loading="lazy" onerror="this.style.display='none'"
                class="rv-card-img w-full h-full object-cover opacity-80 group-hover:opacity-95" />
            ` : ''}
            <div class="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/45 to-black/30"></div>
          </div>

          <div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
            <div class="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md bg-[#090B10]/75 ${meta.badge}">
                <i data-lucide="${isScalp ? 'activity' : 'dumbbell'}" class="w-3 h-3"></i>
                <span>${isScalp ? 'Hair & Scalp' : 'Gym Fitness'}</span>
              </span>
              <span class="text-[10px] font-semibold capitalize px-2 py-0.5 rounded-full border backdrop-blur-md ${diffColors[ex.difficulty] || diffColors.beginner}">
                ${escapeHtml(ex.difficulty)}
              </span>
            </div>
            <div class="pointer-events-auto">${renderCardTopControls(ex, statusBtn)}</div>
          </div>

          <div data-action="open-exercise" data-id="${escapeHtml(ex.id)}" class="absolute bottom-2.5 left-3.5 right-3.5 z-10 cursor-pointer space-y-1">
            <h3 class="text-base font-bold text-white leading-snug drop-shadow group-hover:${isScalp ? 'text-violet-200' : 'text-sky-200'} transition line-clamp-2">
              ${escapeHtml(ex.title)}
            </h3>
            <p class="text-[11px] font-medium ${isScalp ? 'text-violet-300' : 'text-sky-300'} flex items-center gap-1.5">
              <i data-lucide="target" class="w-3.5 h-3.5 shrink-0"></i>
              <span class="truncate">${escapeHtml(ex.targetArea)}</span>
            </p>
          </div>
        </div>

        <div class="p-4 sm:p-5 space-y-3">
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="rounded-xl bg-[#090B10] border border-[#23293A] py-1.5 px-2">
              <p class="text-[10px] text-slate-500 uppercase">Volume</p>
              <p class="text-xs font-bold text-white font-mono truncate">${ex.sets} × ${escapeHtml(ex.repsOrDuration)}</p>
            </div>
            <div class="rounded-xl bg-[#090B10] border border-[#23293A] py-1.5 px-2">
              <p class="text-[10px] text-slate-500 uppercase">Frequency</p>
              <p class="text-xs font-semibold text-slate-200 truncate">${escapeHtml(ex.frequency)}</p>
            </div>
            <div class="rounded-xl bg-[#090B10] border border-[#23293A] py-1.5 px-2">
              <p class="text-[10px] text-slate-500 uppercase">Rest</p>
              <p class="text-xs font-mono text-slate-200">${ex.restSeconds ? `${ex.restSeconds}s` : 'None'}</p>
            </div>
          </div>

          <p class="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-2">${escapeHtml(ex.summary)}</p>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1">
              ${(ex.scheduleDays || []).length
                ? ex.scheduleDays.map(d => `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300">${escapeHtml(d)}</span>`).join('')
                : (ex.equipment || []).slice(0, 2).map(eq => `<span class="text-[10px] px-2 py-0.5 rounded bg-[#090B10] border border-[#23293A] text-slate-400">${escapeHtml(eq)}</span>`).join('')
              }
            </div>
            <div class="text-xs">${renderStarsHtml(ex.personalRating)}</div>
          </div>

          ${ex.personalNotes ? `<p class="text-[11px] text-sky-300/90 bg-sky-500/10 border border-sky-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">Note: ${escapeHtml(ex.personalNotes)}</p>` : ''}
        </div>
      </div>

      <div class="px-4 sm:px-5 py-3.5 bg-[#0D1017] border-t border-[#23293A] flex items-center justify-between gap-2">
        <select data-action="change-item-category" data-id="${escapeHtml(ex.id)}" aria-label="Move category" class="max-w-[130px] rounded-lg bg-[#161A26] border border-[#23293A] text-xs text-slate-300 px-2 py-1.5 outline-none focus:border-sky-500 cursor-pointer">
          ${catOptions}
        </select>

        <div class="flex items-center gap-1.5">
          <button type="button" data-action="log-usage" data-id="${escapeHtml(ex.id)}"
            class="px-2.5 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold flex items-center gap-1 transition" title="Log session completed">
            <i data-lucide="check" class="w-3 h-3 text-emerald-400"></i>
            <span>${ex.usageCount > 0 ? `Done (${ex.usageCount})` : 'Log'}</span>
          </button>
          ${ytId ? `
            <button type="button" data-action="open-player" data-id="${escapeHtml(ex.id)}"
              class="p-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-[#FF0033] transition" title="Watch Form Video">
              <i data-lucide="play" class="w-3.5 h-3.5"></i>
            </button>
          ` : ''}
          <button type="button" data-action="open-exercise" data-id="${escapeHtml(ex.id)}"
            class="px-3 py-1.5 rounded-xl ${isScalp ? 'bg-violet-500 hover:bg-violet-400 text-white' : 'bg-sky-500 hover:bg-sky-400 text-slate-950'} text-xs font-semibold flex items-center gap-1 transition">
            <span>Guide</span>
            <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderRoutineDashboard(activeItems) {
  const sections = [
    {
      title: 'Hair & Face DIY Routine',
      icon: 'droplets',
      accent: 'text-teal-400 border-teal-500/30 bg-teal-500/10',
      items: activeItems.filter(i => i.mediaType === 'remedy')
    },
    {
      title: 'Gym Fitness Plan',
      icon: 'dumbbell',
      accent: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
      items: activeItems.filter(i => i.mediaType === 'exercise' && i.exerciseDomain !== 'hair_scalp')
    },
    {
      title: 'Hair & Scalp Exercises',
      icon: 'activity',
      accent: 'text-violet-400 border-violet-500/30 bg-violet-500/10',
      items: activeItems.filter(i => i.mediaType === 'exercise' && i.exerciseDomain === 'hair_scalp')
    },
    {
      title: 'Currently Reading & Growth Focus',
      icon: 'book-open',
      accent: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
      items: activeItems.filter(i => i.mediaType === 'book' || i.mediaType === 'video' || i.mediaType === 'podcast')
    }
  ].filter(sec => sec.items.length > 0);

  return `
    <div class="space-y-6">
      ${sections.map(sec => `
        <div class="rounded-2xl bg-[#11141D] border border-[#23293A] overflow-hidden">
          <div class="px-5 py-3.5 bg-[#161A26] border-b border-[#23293A] flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg border flex items-center justify-center ${sec.accent}">
                <i data-lucide="${sec.icon}" class="w-4 h-4"></i>
              </div>
              <h3 class="text-sm sm:text-base font-bold text-white">${escapeHtml(sec.title)}</h3>
            </div>
            <span class="font-mono text-xs px-2 py-0.5 rounded-md bg-[#090B10] border border-[#23293A] text-slate-300">${sec.items.length} active</span>
          </div>

          <div class="divide-y divide-[#23293A]">
            ${sec.items.map(item => {
              const openAction = item.mediaType === 'remedy'
                ? 'open-remedy'
                : (item.mediaType === 'exercise' ? 'open-exercise' : (item.mediaType === 'book' ? 'open-book' : 'open-player'));
              const scheduleText = item.mediaType === 'remedy'
                ? `${item.frequency} • ${item.applicationTimeMin}m`
                : (item.mediaType === 'exercise'
                  ? `${item.sets}× ${item.repsOrDuration} • ${item.frequency}`
                  : item.channel);

              return `
                <div class="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#161A26]/40 transition">
                  <div class="min-w-0 space-y-1 cursor-pointer" data-action="${openAction}" data-id="${escapeHtml(item.id)}">
                    <div class="flex flex-wrap items-center gap-2">
                      <h4 class="text-sm font-bold text-white hover:text-indigo-300 transition">${escapeHtml(item.title)}</h4>
                      ${(item.scheduleDays || []).length ? item.scheduleDays.map(d => `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">${escapeHtml(d)}</span>`).join('') : ''}
                    </div>
                    <p class="text-xs text-slate-400">
                      <span>${escapeHtml(scheduleText)}</span>
                      <span class="mx-1.5 text-slate-600">•</span>
                      <span>Last logged: <strong class="text-slate-300">${escapeHtml(formatRelativeDate(item.lastUsedAt))}</strong>${item.usageCount ? ` (${item.usageCount}× total)` : ''}</span>
                    </p>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <button type="button" data-action="log-usage" data-id="${escapeHtml(item.id)}"
                      class="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition">
                      <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
                      <span>Log Done Today</span>
                    </button>
                    <button type="button" data-action="${openAction}" data-id="${escapeHtml(item.id)}"
                      class="px-3 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold transition">
                      Open
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

export function canSupportInProgress(mediaType) {
  return supportsInProgressStatus(mediaType);
}
