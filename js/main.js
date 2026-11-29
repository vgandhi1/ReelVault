// ============================================================================
// Main Application Controller & Delegated Event Wiring
// ============================================================================
import {
  appState,
  loadStaticData,
  supportsInProgressStatus,
  getStatusMeta
} from './state.js';
import { showToast } from './utils.js';
import {
  initStorage,
  setStorageHooks,
  updateItemById,
  deleteItemById,
  deleteCustomCategoryById,
  exportVaultJson,
  importVaultJson,
  executeVaultReset
} from './storage.js';
import {
  setExtractionHooks,
  updateApiKeyIndicator,
  previewPastedVideoLinks,
  handleExtractSubmit,
  runSampleExtraction,
  updateDraftMediaType,
  updateDraftCategory,
  removeDraft,
  discardExtracted,
  saveAllExtracted
} from './extraction.js';
import {
  renderAll,
  renderLibrary,
  renderStatusFilterButtons,
  updateContextualLabels
} from './renderers.js';
import {
  openPlayerModal,
  closePlayerModal,
  attachYouTubeUrlToItem,
  updatePlayerModalWatchButton,
  openBookModal,
  closeBookModal,
  openRemedyModal,
  closeRemedyModal,
  openExerciseModal,
  closeExerciseModal,
  openItemEditorModal,
  closeItemEditorModal,
  setEditorMediaType,
  fetchEditorUrlMetadata,
  toggleEditorScheduleDay,
  saveEditorItem,
  openCategoryModal,
  closeCategoryModal,
  createNewCategory,
  openApiKeyModal,
  closeApiKeyModal,
  saveCustomApiKey,
  clearCustomApiKey,
  openBackupModal,
  closeBackupModal,
  toggleResetConfirm,
  copyReadmeToClipboard,
  startModalTimer,
  pauseModalTimer,
  resetModalTimer,
  closeAllModals
} from './modals.js';

// ============================================================================
// Studio UI Helpers
// ============================================================================
function setStudioMode(mode) {
  appState.studioMode = mode;
  ['video', 'link', 'image', 'text'].forEach(m => {
    const tab = document.getElementById(`tab-${m}`);
    const panel = document.getElementById(`panel-${m}`);
    if (!tab || !panel) return;
    if (m === mode) {
      tab.className = 'studio-tab py-2 px-3 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition bg-[#161A26] text-white shadow';
      panel.classList.remove('hidden');
    } else {
      tab.className = 'studio-tab py-2 px-3 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition text-slate-400 hover:text-slate-200';
      panel.classList.add('hidden');
    }
  });
  const submitLabel = document.getElementById('extract-submit-label');
  if (submitLabel) {
    if (mode === 'link') {
      submitLabel.textContent = 'Fetch Video Link';
    } else {
      updateContextualLabels();
    }
  }
  if (mode === 'link') {
    setTimeout(() => document.getElementById('reel-link-input')?.focus(), 40);
  }
}

function handleFileSelect(event, type) {
  const file = event.target.files?.[0];
  if (!file) return;
  const maxBytes = 18 * 1024 * 1024;
  if (file.size > maxBytes) {
    showToast('File exceeds 18MB limit. Please upload a shorter clip or a screenshot.', 'warning');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const dataUrl = e.target.result;
    const base64Data = dataUrl.split(',')[1];
    appState.uploadedMedia[type] = {
      base64: base64Data,
      mimeType: file.type || (type === 'video' ? 'video/mp4' : 'image/png'),
      name: file.name
    };
    if (type === 'video') {
      document.getElementById('video-empty-state').classList.add('hidden');
      document.getElementById('video-preview-state').classList.remove('hidden');
      document.getElementById('video-preview-player').src = dataUrl;
      document.getElementById('video-file-name').textContent = file.name;
    } else {
      document.getElementById('image-empty-state').classList.add('hidden');
      document.getElementById('image-preview-state').classList.remove('hidden');
      document.getElementById('image-preview-img').src = dataUrl;
      document.getElementById('image-file-name').textContent = file.name;
    }
  };
  reader.readAsDataURL(file);
}

function clearMedia(type) {
  appState.uploadedMedia[type] = null;
  if (type === 'video') {
    document.getElementById('video-file-input').value = '';
    document.getElementById('video-preview-player').src = '';
    document.getElementById('video-preview-state').classList.add('hidden');
    document.getElementById('video-empty-state').classList.remove('hidden');
  } else {
    document.getElementById('image-file-input').value = '';
    document.getElementById('image-preview-img').src = '';
    document.getElementById('image-preview-state').classList.add('hidden');
    document.getElementById('image-empty-state').classList.remove('hidden');
  }
}

function toggleStudioBody() {
  appState.studioExpanded = !appState.studioExpanded;
  const body = document.getElementById('studio-body');
  const icon = document.getElementById('toggle-studio-icon');
  if (body) body.classList.toggle('hidden', !appState.studioExpanded);
  if (icon) icon.setAttribute('data-lucide', appState.studioExpanded ? 'chevron-up' : 'chevron-down');
  if (window.lucide) window.lucide.createIcons();
}

function scrollToStudio() {
  if (!appState.studioExpanded) toggleStudioBody();
  document.getElementById('extraction-studio')?.scrollIntoView({ behavior: 'smooth' });
}

// ============================================================================
// Core State Actions
// ============================================================================
function selectMediaTab(tab) {
  appState.activeMediaTab = tab;
  appState.activeCategory = 'All';
  if (!['book', 'remedy', 'exercise', 'all'].includes(tab) && appState.statusFilter === 'in_progress') {
    appState.statusFilter = 'all';
  }
  updateContextualLabels();
  renderAll();
}

function reopenIfNeeded(reopenType, itemId) {
  if (reopenType === 'book') openBookModal(itemId);
  else if (reopenType === 'remedy') openRemedyModal(itemId);
  else if (reopenType === 'exercise') openExerciseModal(itemId);
}

async function cycleItemStatus(itemId, reopenType = '') {
  const target = appState.items.find(v => v.id === itemId);
  if (!target) return;

  let nextStatus = target.status === 'done' ? 'todo' : 'done';
  if (supportsInProgressStatus(target.mediaType)) {
    const order = ['todo', 'in_progress', 'done'];
    nextStatus = order[(order.indexOf(target.status || 'todo') + 1) % order.length];
  }

  await updateItemById(itemId, { status: nextStatus, watched: nextStatus === 'done' });
  updatePlayerModalWatchButton(itemId);
  if (reopenType) reopenIfNeeded(reopenType, itemId);
  showToast(`Status: ${getStatusMeta(target.mediaType, nextStatus).label}`, 'info');
}

async function toggleFavorite(itemId, reopenType = '') {
  const target = appState.items.find(v => v.id === itemId);
  if (!target) return;
  const nextFav = !target.favorite;
  await updateItemById(itemId, { favorite: nextFav });
  if (reopenType) reopenIfNeeded(reopenType, itemId);
  showToast(nextFav ? 'Added to Favorites ★' : 'Removed from Favorites', 'info');
}

async function rateItem(itemId, rating, reopenType = '') {
  const target = appState.items.find(v => v.id === itemId);
  if (!target) return;
  await updateItemById(itemId, { personalRating: Number(rating) });
  if (reopenType) reopenIfNeeded(reopenType, itemId);
  showToast(`Rated ${rating}/5 ★`, 'success');
}

async function logItemUsage(itemId, reopenType = '') {
  const target = appState.items.find(v => v.id === itemId);
  if (!target) return;
  const nextCount = (Number(target.usageCount) || 0) + 1;
  await updateItemById(itemId, {
    usageCount: nextCount,
    lastUsedAt: Date.now()
  });
  if (reopenType) reopenIfNeeded(reopenType, itemId);
  showToast(`Logged "${target.title}" (${nextCount}× total)!`, 'success');
}

function resetFilters() {
  appState.activeCategory = 'All';
  appState.statusFilter = 'all';
  appState.onlyRecent30d = false;
  appState.onlyFavorites = false;
  appState.sortBy = 'latest';
  const searchEl = document.getElementById('search-input');
  if (searchEl) searchEl.value = '';
  const sortEl = document.getElementById('sort-select');
  if (sortEl) sortEl.value = 'latest';
  renderStatusFilterButtons();
  renderAll();
}

// ============================================================================
// Centralized Delegated Event Listeners (Zero Unsafe Inline Handlers)
// ============================================================================
function setupEventDelegation() {
  // Clicks
  document.addEventListener('click', async (e) => {
    // Backdrop click to close modals
    if (e.target.dataset?.backdropModal) {
      closeModalByName(e.target.dataset.backdropModal);
      return;
    }

    const el = e.target.closest('[data-action]');
    if (!el) return;

    const action = el.dataset.action;
    const id = el.dataset.id;
    const reopen = el.dataset.reopen || '';

    switch (action) {
      case 'select-media-tab':
        selectMediaTab(el.dataset.tab);
        break;
      case 'select-category':
        if (el.dataset.toggle === 'true' && appState.activeCategory === el.dataset.category) {
          appState.activeCategory = 'All';
        } else {
          appState.activeCategory = el.dataset.category;
        }
        renderAll();
        break;
      case 'delete-custom-category':
        e.stopPropagation();
        await deleteCustomCategoryById(el.dataset.catId, el.dataset.catName);
        showToast(`Deleted category "${el.dataset.catName}"`, 'info');
        break;
      case 'set-status-filter':
        appState.statusFilter = el.dataset.status;
        renderStatusFilterButtons();
        renderLibrary();
        if (window.lucide) window.lucide.createIcons();
        break;
      case 'toggle-recent-30d':
        appState.onlyRecent30d = !appState.onlyRecent30d;
        renderStatusFilterButtons();
        renderLibrary();
        if (window.lucide) window.lucide.createIcons();
        break;
      case 'toggle-favorites':
        appState.onlyFavorites = !appState.onlyFavorites;
        renderStatusFilterButtons();
        renderLibrary();
        if (window.lucide) window.lucide.createIcons();
        break;
      case 'reset-filters':
        resetFilters();
        break;
      case 'open-player':
        openPlayerModal(id);
        break;
      case 'open-book':
        openBookModal(id);
        break;
      case 'open-remedy':
        openRemedyModal(id);
        break;
      case 'open-exercise':
        openExerciseModal(id);
        break;
      case 'open-editor':
        openItemEditorModal(id || null);
        break;
      case 'cycle-status':
        e.stopPropagation();
        await cycleItemStatus(id, reopen);
        break;
      case 'toggle-favorite':
        e.stopPropagation();
        await toggleFavorite(id, reopen);
        break;
      case 'rate-item':
        e.stopPropagation();
        await rateItem(id, el.dataset.rating, reopen || (document.getElementById('remedy-modal')?.classList.contains('hidden') ? 'exercise' : 'remedy'));
        break;
      case 'log-usage':
        e.stopPropagation();
        await logItemUsage(id, reopen);
        break;
      case 'delete-item':
        e.stopPropagation();
        await deleteItemById(id);
        showToast('Removed from Vault', 'info');
        break;
      case 'attach-yt-url':
        await attachYouTubeUrlToItem(id);
        break;
      case 'toggle-player-done':
        if (appState.activeModalItemId) {
          await cycleItemStatus(appState.activeModalItemId);
        }
        break;
      case 'timer-start':
        startModalTimer(Number(el.dataset.seconds));
        break;
      case 'timer-pause':
        pauseModalTimer();
        break;
      case 'timer-reset':
        resetModalTimer(Number(el.dataset.seconds));
        break;
      case 'set-editor-type':
        setEditorMediaType(el.dataset.type, false);
        break;
      case 'fetch-editor-url':
        await fetchEditorUrlMetadata({ silent: false, overwriteExisting: true });
        break;
      case 'toggle-schedule-day':
        toggleEditorScheduleDay(el.dataset.day);
        break;
      case 'save-editor-item':
        await saveEditorItem();
        break;
      case 'close-modal':
        closeModalByName(el.dataset.modal);
        break;
      case 'set-studio-mode':
        setStudioMode(el.dataset.mode);
        break;
      case 'clear-media':
        e.preventDefault();
        e.stopPropagation();
        clearMedia(el.dataset.type);
        break;
      case 'toggle-studio-body':
        toggleStudioBody();
        break;
      case 'scroll-to-studio':
        scrollToStudio();
        break;
      case 'extract-submit':
        await handleExtractSubmit();
        break;
      case 'run-sample':
        await runSampleExtraction(setStudioMode);
        break;
      case 'draft-remove':
        removeDraft(Number(el.dataset.index));
        break;
      case 'discard-drafts':
        discardExtracted();
        break;
      case 'save-all-drafts':
        await saveAllExtracted();
        break;
      case 'open-category-modal':
        openCategoryModal();
        break;
      case 'create-category':
        await createNewCategory(renderAll);
        break;
      case 'open-apikey-modal':
        openApiKeyModal();
        break;
      case 'save-apikey':
        saveCustomApiKey();
        break;
      case 'clear-apikey':
        clearCustomApiKey();
        break;
      case 'open-backup-modal':
        openBackupModal();
        break;
      case 'export-json':
        exportVaultJson();
        break;
      case 'toggle-reset-confirm':
        toggleResetConfirm(el.dataset.show === 'true');
        break;
      case 'execute-reset':
        await executeVaultReset();
        toggleResetConfirm(false);
        closeBackupModal();
        break;
      case 'copy-readme':
        await copyReadmeToClipboard();
        break;
      default:
        break;
    }
  });

  // Change events (selects & file inputs)
  document.addEventListener('change', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'change-item-category') {
      await updateItemById(el.dataset.id, { category: el.value });
      showToast(`Moved to "${el.value}"`, 'info');
    } else if (action === 'change-sort') {
      appState.sortBy = el.value;
      renderLibrary();
      if (window.lucide) window.lucide.createIcons();
    } else if (action === 'draft-type') {
      await updateDraftMediaType(Number(el.dataset.index), el.value);
    } else if (action === 'draft-category') {
      updateDraftCategory(Number(el.dataset.index), el.value);
    } else if (action === 'file-select') {
      handleFileSelect(e, el.dataset.type);
    } else if (action === 'import-json') {
      importVaultJson(e, closeBackupModal);
    }
  });

  // Search input
  document.getElementById('search-input')?.addEventListener('input', () => {
    renderLibrary();
    if (window.lucide) window.lucide.createIcons();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  document.getElementById('new-category-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') createNewCategory(renderAll);
  });

  document.getElementById('gemini-apikey-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveCustomApiKey();
  });

  // Live preview when pasting YouTube URLs in the Video Link studio tab
  let linkPreviewTimer = null;
  document.getElementById('reel-link-input')?.addEventListener('input', () => {
    clearTimeout(linkPreviewTimer);
    linkPreviewTimer = setTimeout(() => previewPastedVideoLinks(), 250);
  });
  document.getElementById('reel-link-input')?.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      handleExtractSubmit();
    }
  });

  // Auto-fetch YouTube metadata when pasting a link into Add/Edit Item modal
  let editorUrlTimer = null;
  document.getElementById('editor-url')?.addEventListener('input', () => {
    clearTimeout(editorUrlTimer);
    editorUrlTimer = setTimeout(() => {
      if (['video', 'podcast', 'exercise'].includes(appState.editorMediaType)) {
        fetchEditorUrlMetadata({ silent: true, overwriteExisting: false });
      }
    }, 300);
  });
}

function closeModalByName(name) {
  const map = {
    player: closePlayerModal,
    book: closeBookModal,
    remedy: closeRemedyModal,
    exercise: closeExerciseModal,
    editor: closeItemEditorModal,
    category: closeCategoryModal,
    apikey: closeApiKeyModal,
    backup: closeBackupModal
  };
  if (map[name]) map[name]();
}

function setupDragAndDrop() {
  const zones = [
    { id: 'video-dropzone', type: 'video' },
    { id: 'image-dropzone', type: 'image' }
  ];
  zones.forEach(({ id, type }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('border-indigo-500', 'bg-[#161A26]/60');
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('border-indigo-500', 'bg-[#161A26]/60');
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('border-indigo-500', 'bg-[#161A26]/60');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleFileSelect({ target: { files: [file], value: '' } }, type);
    });
  });
}

// ============================================================================
// Bootstrap
// ============================================================================
window.addEventListener('DOMContentLoaded', async () => {
  setStorageHooks({ onRender: renderAll });
  setExtractionHooks({
    onOpenApiKeyModal: openApiKeyModal,
    onSelectMediaTab: selectMediaTab
  });

  setupEventDelegation();
  setupDragAndDrop();
  updateApiKeyIndicator();

  try {
    await loadStaticData();
    await initStorage();
  } catch (err) {
    console.error('Initialization error:', err);
    showToast('Failed to load starter catalogs. Please serve over HTTP/GitHub Pages.', 'error');
  }

  if (window.lucide) window.lucide.createIcons();
});
