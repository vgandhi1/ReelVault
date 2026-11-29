// ============================================================================
// Interactive Modals: Video/Podcast Player, Book, DIY Remedy (w/ Timer),
// Exercise (w/ Timer & Form Demo), Unified Add/Edit Editor, Category, Backup
// ============================================================================
import {
  appState,
  STORAGE_KEYS,
  WEEK_DAYS,
  getAllCategoryNames,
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
  formatRelativeDate,
  detectIrritants,
  parseLinesList,
  parseCommaList,
  parseIngredientsText,
  formatIngredientsText,
  renderStarsHtml,
  showToast
} from './utils.js';
import { lookupOpenLibraryBook, lookupYouTubeVideo } from './enrichment.js';
import { persistItem, updateItemById, persistCategory } from './storage.js';
import { updateApiKeyIndicator, classifyTopicLocally } from './extraction.js';

export const GITHUB_README_CONTENT = `# ReelVault — Personal Growth, DIY Remedies & Fitness Vault

Turn short-form Reels ("Watch these 5 videos", BookTok reading lists, DIY hair/face remedies, gym workouts, and scalp exercises) into an organized, searchable personal library.

## Features
- **Personal Growth Vaults**: Separate tabs for **Videos** (24 curated talks), **Books** (Open Library covers & links), and **Podcasts** (Spotify, Apple Podcasts & inline YT).
- **DIY Remedies Vault**: Store latest **Hair Remedies** & **Face/Skin** recipes with interactive ingredient checklists, built-in prep/application timers, and patch-test safety reminders.
- **Exercises Vault**: Track **Gym Fitness** workouts and **Hair & Scalp Exercises** with sets, reps/duration, form cues, weekly schedule chips, and inline YouTube demos.
- **My Routine Dashboard**: View all active remedies, workouts, scalp exercises, and books in one place with one-click session logging.
- **AI Extraction Studio**: Upload a Reel video, photo, or paste captions to extract structured videos, books, podcasts, DIY recipes, or workouts via Gemini (\`gemini-2.5-flash\`) or the Smart Offline Text Parser.
- **Zero-Backend GitHub Pages Ready**: Runs directly on GitHub Pages with \`localStorage\` persistence, JSON backup/restore, and optional Firebase sync.

## Host on GitHub Pages
1. Upload the repository root (\`index.html\`, \`styles/\`, \`data/\`, \`js/\`, \`.nojekyll\`) to GitHub.
2. Go to **Settings → Pages** → Deploy from \`main\` / \`/(root)\`.
3. *(Optional)* Click **API Key** in the app header to paste your free Google AI Studio Gemini key for video/photo scanning.`;

// ============================================================================
// Built-in Countdown Timer (Shared by Remedy & Exercise Modals)
// ============================================================================
let timerInterval = null;
let timerRemainingSec = 0;
let timerInitialSec = 0;

export function stopModalTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function formatTimerDisplay(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const TIMER_RING_CIRCUMFERENCE = 2 * Math.PI * 22; // r=22 -> ~138.23

function updateTimerDom() {
  document.querySelectorAll('.modal-timer-display').forEach(el => {
    el.textContent = formatTimerDisplay(timerRemainingSec);
  });
  const ratio = timerInitialSec > 0 ? Math.max(0, Math.min(1, timerRemainingSec / timerInitialSec)) : 1;
  const offset = TIMER_RING_CIRCUMFERENCE * (1 - ratio);
  document.querySelectorAll('.rv-timer-ring').forEach(ring => {
    ring.style.strokeDashoffset = String(offset.toFixed(2));
    ring.classList.toggle('rv-timer-running', Boolean(timerInterval));
  });
}

export function startModalTimer(defaultSeconds) {
  if (timerRemainingSec <= 0 && defaultSeconds) {
    timerInitialSec = Number(defaultSeconds);
    timerRemainingSec = timerInitialSec;
  }
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    timerRemainingSec -= 1;
    updateTimerDom();
    if (timerRemainingSec <= 0) {
      stopModalTimer();
      updateTimerDom();
      showToast('Timer finished!', 'success');
    }
  }, 1000);
  updateTimerDom();
}

export function pauseModalTimer() {
  stopModalTimer();
  updateTimerDom();
}

export function resetModalTimer(seconds) {
  stopModalTimer();
  timerInitialSec = Number(seconds) || 60;
  timerRemainingSec = timerInitialSec;
  updateTimerDom();
}

function renderTimerRingWidget(label, defaultSec, strokeColor, textCls) {
  return `
    <div class="rounded-xl bg-[#090B10] border border-[#23293A] p-3.5 flex items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="relative w-14 h-14 flex items-center justify-center shrink-0">
          <svg class="w-14 h-14" viewBox="0 0 52 52">
            <circle cx="26" cy="26" r="22" fill="none" stroke="#1E2434" stroke-width="4" />
            <circle class="rv-timer-ring" cx="26" cy="26" r="22" fill="none" stroke="${strokeColor}" stroke-width="4" stroke-linecap="round"
              stroke-dasharray="${TIMER_RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="0" />
          </svg>
          <span class="modal-timer-display absolute text-[11px] font-mono font-bold ${textCls}">${formatTimerDisplay(defaultSec)}</span>
        </div>
        <div>
          <p class="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">${escapeHtml(label)}</p>
          <p class="modal-timer-display text-lg font-mono font-bold ${textCls}">${formatTimerDisplay(defaultSec)}</p>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" data-action="timer-start" data-seconds="${defaultSec}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition">Start</button>
        <button type="button" data-action="timer-pause" class="px-2.5 py-1.5 rounded-lg bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-medium transition">Pause</button>
        <button type="button" data-action="timer-reset" data-seconds="${defaultSec}" class="p-1.5 rounded-lg bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-400 hover:text-white transition" title="Reset Timer">
          <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    </div>
  `;
}

// ============================================================================
// 1. Embedded Video / Podcast / Exercise Demo Player Modal
// ============================================================================
export function openPlayerModal(itemId) {
  const item = appState.items.find(v => v.id === itemId);
  if (!item) return;
  appState.activeModalItemId = itemId;

  document.getElementById('player-modal-category').textContent = item.category;
  document.getElementById('player-modal-channel').textContent = item.channel;
  document.getElementById('player-modal-title').textContent = item.title;
  document.getElementById('player-modal-summary').textContent = item.summary;
  document.getElementById('player-modal-yt-link').href = safeExternalUrl(item.youtubeUrl);
  document.getElementById('player-modal-yt-label').textContent =
    item.mediaType === 'podcast' ? 'Open Podcast on YT' : 'Open YouTube';

  const embedContainer = document.getElementById('player-embed-container');
  const ytId = item.youtubeId || extractYouTubeId(item.youtubeUrl);

  if (ytId) {
    embedContainer.innerHTML = `
      <iframe class="w-full h-full"
        src="https://www.youtube.com/embed/${escapeHtml(ytId)}?autoplay=1&rel=0"
        title="${escapeHtml(item.title)}" frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowfullscreen></iframe>
    `;
  } else {
    embedContainer.innerHTML = `
      <div class="p-8 text-center max-w-md space-y-4">
        <div class="w-14 h-14 rounded-2xl bg-[#FF0033]/15 border border-[#FF0033]/30 text-[#FF0033] flex items-center justify-center mx-auto">
          <i data-lucide="${item.mediaType === 'podcast' ? 'headphones' : 'youtube'}" class="w-7 h-7"></i>
        </div>
        <h4 class="text-base font-bold text-white">Direct Video ID Not Linked Yet</h4>
        <p class="text-xs text-slate-400 leading-relaxed">Launch YouTube search above to find the exact clip, or paste its YouTube URL below to enable inline playback.</p>
        <div class="flex flex-col sm:flex-row gap-2">
          <input id="link-yt-id-input" type="text" placeholder="Paste YouTube URL or ID..." class="flex-1 rounded-xl bg-[#090B10] border border-[#23293A] px-3 py-2 text-xs text-white outline-none font-mono" />
          <button type="button" data-action="attach-yt-url" data-id="${escapeHtml(item.id)}" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition">Link & Play</button>
        </div>
      </div>
    `;
  }

  updatePlayerModalWatchButton(itemId);
  document.getElementById('player-modal').classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export async function attachYouTubeUrlToItem(itemId) {
  const inputVal = document.getElementById('link-yt-id-input')?.value.trim();
  const parsedId = extractYouTubeId(inputVal);
  if (!parsedId) {
    showToast('Please paste a valid YouTube link or 11-character video ID.', 'warning');
    return;
  }
  await updateItemById(itemId, {
    youtubeId: parsedId,
    youtubeUrl: `https://www.youtube.com/watch?v=${parsedId}`
  });
  showToast('Linked YouTube video!', 'success');
  openPlayerModal(itemId);
}

export function updatePlayerModalWatchButton(itemId) {
  const item = appState.items.find(v => v.id === itemId);
  const label = document.getElementById('player-modal-watch-label');
  if (item && label) {
    label.textContent = getStatusMeta(item.mediaType, item.status).label;
  }
}

export function closePlayerModal() {
  const container = document.getElementById('player-embed-container');
  if (container) container.innerHTML = '';
  document.getElementById('player-modal')?.classList.add('hidden');
  appState.activeModalItemId = null;
}

// ============================================================================
// 2. Book Details Modal
// ============================================================================
export function openBookModal(itemId) {
  const b = appState.items.find(v => v.id === itemId);
  if (!b) return;
  const links = buildBookLinks(b);
  const coverUrl = b.coverUrl ? safeExternalUrl(b.coverUrl) : '';
  const st = getStatusMeta('book', b.status);

  document.getElementById('book-modal-body').innerHTML = `
    <div class="flex flex-col sm:flex-row gap-5">
      <div class="shrink-0 flex justify-center">
        ${coverUrl ? `
          <img src="${coverUrl}" alt="${escapeHtml(b.title)}" class="w-36 h-52 object-cover rounded-lg book-spine-shadow border border-[#23293A]" />
        ` : `
          <div class="w-36 h-52 rounded-lg bg-gradient-to-br from-amber-900/60 via-[#161A26] to-[#090B10] border border-amber-500/30 p-3 flex flex-col justify-between book-spine-shadow">
            <span class="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">Book</span>
            <span class="text-sm font-bold text-white leading-snug">${escapeHtml(b.title)}</span>
            <span class="text-xs text-slate-400">${escapeHtml(b.channel)}</span>
          </div>
        `}
      </div>
      <div class="flex-1 space-y-3 min-w-0">
        <div>
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-indigo-500/15 text-indigo-300 border-indigo-500/30">${escapeHtml(b.category)}</span>
            <button type="button" data-action="cycle-status" data-id="${escapeHtml(b.id)}" data-reopen="book" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.cls} transition">
              ${st.label}
            </button>
            <button type="button" data-action="open-editor" data-id="${escapeHtml(b.id)}" class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[#23293A] bg-[#161A26] text-slate-300 hover:text-white transition">
              Edit / Notes
            </button>
          </div>
          <h3 class="text-lg font-bold text-white leading-snug">${escapeHtml(b.title)}</h3>
          <p class="text-sm text-amber-300 font-medium">${escapeHtml(b.channel)}</p>
        </div>

        <div class="flex flex-wrap gap-2 text-xs text-slate-400">
          ${b.publishYear ? `<span class="px-2.5 py-1 rounded-lg bg-[#090B10] border border-[#23293A]">Published: <strong class="text-slate-200">${escapeHtml(b.publishYear)}</strong></span>` : ''}
          ${b.pageCount ? `<span class="px-2.5 py-1 rounded-lg bg-[#090B10] border border-[#23293A]">Pages: <strong class="text-slate-200">${escapeHtml(b.pageCount)}</strong></span>` : ''}
          ${b.rating ? `<span class="px-2.5 py-1 rounded-lg bg-[#090B10] border border-[#23293A]">OL Rating: <strong class="text-amber-300">★ ${escapeHtml(b.rating)}</strong></span>` : ''}
          ${b.isbn ? `<span class="px-2.5 py-1 rounded-lg bg-[#090B10] border border-[#23293A] font-mono">ISBN: <strong class="text-slate-200">${escapeHtml(b.isbn)}</strong></span>` : ''}
        </div>

        <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHtml(b.summary)}</p>
        ${b.personalNotes ? `<div class="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-200"><strong>My Notes:</strong> ${escapeHtml(b.personalNotes)}</div>` : ''}

        <div class="grid grid-cols-2 gap-2 pt-2">
          <a href="${links.openLibrary}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 text-center transition">Open Library ↗</a>
          <a href="${links.goodreads}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl text-xs font-semibold bg-[#161A26] hover:bg-[#1E2434] text-slate-100 border border-[#23293A] text-center transition">Goodreads ↗</a>
          <a href="${links.worldcat}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl text-xs font-semibold bg-[#161A26] hover:bg-[#1E2434] text-slate-100 border border-[#23293A] text-center transition">Local Library ↗</a>
          <a href="${links.amazon}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl text-xs font-semibold bg-[#161A26] hover:bg-[#1E2434] text-slate-100 border border-[#23293A] text-center transition">Amazon Books ↗</a>
        </div>
      </div>
    </div>
  `;
  document.getElementById('book-modal').classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export function closeBookModal() {
  document.getElementById('book-modal')?.classList.add('hidden');
}

// ============================================================================
// 3. DIY Remedy Detail Modal (Checklist, Steps, Timer, Patch-Test Safety)
// ============================================================================
export function openRemedyModal(itemId) {
  const rem = appState.items.find(v => v.id === itemId);
  if (!rem) return;
  stopModalTimer();
  const defaultTimerSec = Math.max(60, (Number(rem.applicationTimeMin) || 15) * 60);
  timerInitialSec = defaultTimerSec;
  timerRemainingSec = defaultTimerSec;

  const isFace = rem.remedyTarget === 'face';
  const st = getStatusMeta('remedy', rem.status);
  const irritants = detectIrritants(rem);
  const heroImg = rem.imageUrl ? safeExternalUrl(rem.imageUrl) : getDefaultItemImage(rem);

  document.getElementById('remedy-modal-body').innerHTML = `
    <div class="space-y-5">
      ${heroImg ? `
        <div class="relative h-36 sm:h-44 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 overflow-hidden border-b border-[#23293A]">
          <img src="${escapeHtml(heroImg)}" alt="${escapeHtml(rem.title)}" class="rv-hero-img w-full h-full object-cover opacity-85" />
          <div class="absolute inset-0 bg-gradient-to-t from-[#11141D] via-[#11141D]/35 to-black/25"></div>
          <svg class="absolute right-5 top-4 w-16 h-16 opacity-65 pointer-events-none" viewBox="0 0 64 64" fill="none">
            <circle class="rv-droplet" cx="44" cy="40" r="3.2" fill="${isFace ? '#F472B6' : '#2DD4BF'}" />
            <circle class="rv-droplet rv-droplet-delay-1" cx="28" cy="46" r="2.1" fill="${isFace ? '#FBBF24' : '#5EEAD4'}" />
          </svg>
        </div>
      ` : ''}

      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${isFace ? 'bg-pink-500/15 text-pink-300 border-pink-500/30' : 'bg-teal-500/15 text-teal-300 border-teal-500/30'}">
              ${isFace ? 'Face & Skin DIY' : 'Hair DIY Remedy'}
            </span>
            <button type="button" data-action="cycle-status" data-id="${escapeHtml(rem.id)}" data-reopen="remedy"
              class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.cls} transition">
              ${st.label}
            </button>
            <span class="text-xs">${renderStarsHtml(rem.personalRating, rem.id, true)}</span>
          </div>
          <h3 class="text-lg sm:text-xl font-bold text-white leading-snug">${escapeHtml(rem.title)}</h3>
          <p class="text-xs text-slate-400">Source: <span class="text-slate-200">${escapeHtml(rem.channel)}</span> • Last used: <span class="text-slate-200">${escapeHtml(formatRelativeDate(rem.lastUsedAt))}</span> (${rem.usageCount || 0}×)</p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-action="log-usage" data-id="${escapeHtml(rem.id)}" data-reopen="remedy"
            class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition">
            <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
            <span>Mark Used Today</span>
          </button>
          <button type="button" data-action="open-editor" data-id="${escapeHtml(rem.id)}"
            class="px-3 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold transition">
            Edit
          </button>
        </div>
      </div>

      <!-- Key Stats + Animated Ring Application Timer -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="rounded-xl bg-[#090B10] border border-[#23293A] p-3.5 space-y-1.5 text-xs">
          <div class="flex justify-between"><span class="text-slate-400">Frequency</span><strong class="text-white">${escapeHtml(rem.frequency)}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Best Time</span><strong class="text-slate-200">${escapeHtml(rem.bestTime)}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Prep / Apply</span><strong class="text-slate-200">${rem.prepTimeMin}m / ${rem.applicationTimeMin}m</strong></div>
        </div>

        ${renderTimerRingWidget('Application Timer', defaultTimerSec, isFace ? '#F472B6' : '#2DD4BF', isFace ? 'text-pink-300' : 'text-teal-300')}
      </div>

      <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHtml(rem.summary)}</p>

      <!-- Interactive Ingredient Checklist -->
      <div class="space-y-2">
        <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <i data-lucide="list-checks" class="w-4 h-4 ${isFace ? 'text-pink-400' : 'text-teal-400'}"></i>
          <span>Ingredients Checklist (${(rem.ingredients || []).length})</span>
        </h4>
        ${(rem.ingredients || []).length ? `
          <div class="rounded-xl bg-[#090B10] border border-[#23293A] divide-y divide-[#23293A]/70">
            ${rem.ingredients.map((ing, i) => `
              <label class="flex items-center gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[#161A26]/40 transition text-xs sm:text-sm">
                <input type="checkbox" class="ingredient-check rounded border-slate-600 bg-[#161A26] text-teal-500 focus:ring-0" id="ing-${i}" />
                <span class="text-slate-200">${ing.amount ? `<strong class="${isFace ? 'text-pink-300' : 'text-teal-300'}">${escapeHtml(ing.amount)}</strong> — ` : ''}${escapeHtml(ing.name)}</span>
              </label>
            `).join('')}
          </div>
        ` : '<p class="text-xs text-slate-500">No ingredients listed yet. Click Edit to add measurements.</p>'}
      </div>

      <!-- Preparation & Application Steps -->
      ${(rem.steps || []).length ? `
        <div class="space-y-2">
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400">How to Prepare & Apply</h4>
          <ol class="space-y-2">
            ${rem.steps.map((step, i) => `
              <li class="flex gap-3 text-xs sm:text-sm text-slate-300 bg-[#090B10] border border-[#23293A] rounded-xl p-3">
                <span class="w-5 h-5 rounded-full ${isFace ? 'bg-pink-500/20 text-pink-300' : 'bg-teal-500/20 text-teal-300'} font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
                <span class="leading-relaxed">${escapeHtml(step)}</span>
              </li>
            `).join('')}
          </ol>
        </div>
      ` : ''}

      <!-- Suitability & Avoid Tags -->
      ${(rem.suitableFor?.length || rem.avoidIf?.length) ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          ${rem.suitableFor?.length ? `
            <div class="rounded-xl bg-emerald-950/20 border border-emerald-500/25 p-3 space-y-1.5">
              <p class="font-semibold text-emerald-300">Best Suited For</p>
              <div class="flex flex-wrap gap-1.5">${rem.suitableFor.map(t => `<span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200">${escapeHtml(t)}</span>`).join('')}</div>
            </div>
          ` : ''}
          ${rem.avoidIf?.length ? `
            <div class="rounded-xl bg-rose-950/20 border border-rose-500/25 p-3 space-y-1.5">
              <p class="font-semibold text-rose-300">Avoid / Caution If</p>
              <div class="flex flex-wrap gap-1.5">${rem.avoidIf.map(t => `<span class="px-2 py-0.5 rounded bg-rose-500/15 text-rose-200">${escapeHtml(t)}</span>`).join('')}</div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Safety & Patch-Test Callout -->
      <div class="rounded-xl bg-amber-950/25 border border-amber-500/35 p-3.5 flex gap-3 text-xs text-amber-200">
        <i data-lucide="shield-alert" class="w-4 h-4 text-amber-400 shrink-0 mt-0.5"></i>
        <div class="space-y-1">
          <p class="font-semibold text-amber-300">Safety & Patch-Test Note${irritants.length ? ` (${irritants.join(', ')})` : ''}</p>
          <p class="leading-relaxed text-amber-100/90">${escapeHtml(rem.safetyNote)}</p>
        </div>
      </div>

      ${rem.personalNotes ? `<div class="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-3 text-xs text-indigo-200"><strong>My Personal Notes:</strong> ${escapeHtml(rem.personalNotes)}</div>` : ''}

      ${rem.sourceUrl ? `
        <div class="pt-1 flex justify-end">
          <a href="${safeExternalUrl(rem.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition">
            <span>Open Original Source</span>
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
          </a>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('remedy-modal').classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export function closeRemedyModal() {
  stopModalTimer();
  document.getElementById('remedy-modal')?.classList.add('hidden');
}

// ============================================================================
// 4. Exercise Detail Modal (Gym Fitness & Hair/Scalp)
// ============================================================================
export function openExerciseModal(itemId) {
  const ex = appState.items.find(v => v.id === itemId);
  if (!ex) return;
  stopModalTimer();
  const isScalp = ex.exerciseDomain === 'hair_scalp';
  const defaultSec = isScalp ? 240 : (Number(ex.restSeconds) || 90);
  timerInitialSec = defaultSec;
  timerRemainingSec = defaultSec;

  const st = getStatusMeta('exercise', ex.status);
  const ytId = ex.youtubeId || extractYouTubeId(ex.youtubeUrl);
  const heroImg = ex.imageUrl ? safeExternalUrl(ex.imageUrl) : getDefaultItemImage(ex);

  document.getElementById('exercise-modal-body').innerHTML = `
    <div class="space-y-5">
      ${heroImg ? `
        <div class="relative h-36 sm:h-44 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 overflow-hidden border-b border-[#23293A]">
          <img src="${escapeHtml(heroImg)}" alt="${escapeHtml(ex.title)}" class="rv-hero-img w-full h-full object-cover opacity-85" />
          <div class="absolute inset-0 bg-gradient-to-t from-[#11141D] via-[#11141D]/35 to-black/25"></div>
        </div>
      ` : ''}

      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${isScalp ? 'bg-violet-500/15 text-violet-300 border-violet-500/30' : 'bg-sky-500/15 text-sky-300 border-sky-500/30'}">
              ${isScalp ? 'Hair & Scalp Exercise' : 'Gym Fitness'}
            </span>
            <button type="button" data-action="cycle-status" data-id="${escapeHtml(ex.id)}" data-reopen="exercise"
              class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.cls} transition">
              ${st.label}
            </button>
            <span class="text-xs">${renderStarsHtml(ex.personalRating, ex.id, true)}</span>
          </div>
          <h3 class="text-lg sm:text-xl font-bold text-white leading-snug">${escapeHtml(ex.title)}</h3>
          <p class="text-xs text-slate-400">Target: <span class="text-slate-200 font-medium">${escapeHtml(ex.targetArea)}</span> • Last logged: <span class="text-slate-200">${escapeHtml(formatRelativeDate(ex.lastUsedAt))}</span> (${ex.usageCount || 0}×)</p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-action="log-usage" data-id="${escapeHtml(ex.id)}" data-reopen="exercise"
            class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition">
            <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
            <span>Log Session</span>
          </button>
          <button type="button" data-action="open-editor" data-id="${escapeHtml(ex.id)}"
            class="px-3 py-1.5 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-slate-200 text-xs font-semibold transition">
            Edit
          </button>
        </div>
      </div>

      <!-- Volume + Animated Ring Rest/Session Timer -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="rounded-xl bg-[#090B10] border border-[#23293A] p-3.5 space-y-1.5 text-xs">
          <div class="flex justify-between"><span class="text-slate-400">Sets × Reps/Duration</span><strong class="text-white font-mono">${ex.sets} × ${escapeHtml(ex.repsOrDuration)}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Frequency</span><strong class="text-slate-200">${escapeHtml(ex.frequency)}</strong></div>
          <div class="flex justify-between"><span class="text-slate-400">Equipment</span><strong class="text-slate-200 truncate max-w-[180px]">${escapeHtml((ex.equipment || []).join(', '))}</strong></div>
        </div>

        ${renderTimerRingWidget(isScalp ? 'Session Timer' : 'Rest Timer', defaultSec, isScalp ? '#A78BFA' : '#38BDF8', isScalp ? 'text-violet-300' : 'text-sky-300')}
      </div>

      ${(ex.scheduleDays || []).length ? `
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          <span class="text-slate-400 mr-1">Scheduled:</span>
          ${WEEK_DAYS.map(day => {
            const active = ex.scheduleDays.includes(day);
            return `<span class="px-2 py-0.5 rounded-md font-mono text-[11px] border ${active ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 font-semibold' : 'bg-[#090B10] border-[#23293A] text-slate-600'}">${day}</span>`;
          }).join('')}
        </div>
      ` : ''}

      <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHtml(ex.summary)}</p>

      ${(ex.steps || []).length ? `
        <div class="space-y-2">
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400">Execution Steps</h4>
          <ol class="space-y-2">
            ${ex.steps.map((step, i) => `
              <li class="flex gap-3 text-xs sm:text-sm text-slate-300 bg-[#090B10] border border-[#23293A] rounded-xl p-3">
                <span class="w-5 h-5 rounded-full ${isScalp ? 'bg-violet-500/20 text-violet-300' : 'bg-sky-500/20 text-sky-300'} font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
                <span class="leading-relaxed">${escapeHtml(step)}</span>
              </li>
            `).join('')}
          </ol>
        </div>
      ` : ''}

      ${(ex.formCues || []).length ? `
        <div class="rounded-xl bg-sky-950/20 border border-sky-500/25 p-3.5 space-y-1.5 text-xs">
          <p class="font-semibold text-sky-300">Key Form Cues</p>
          <ul class="list-disc pl-4 space-y-1 text-slate-300">
            ${ex.formCues.map(c => `<li>${escapeHtml(c)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div class="rounded-xl bg-amber-950/25 border border-amber-500/35 p-3.5 flex gap-3 text-xs text-amber-200">
        <i data-lucide="alert-triangle" class="w-4 h-4 text-amber-400 shrink-0 mt-0.5"></i>
        <p class="leading-relaxed"><strong class="text-amber-300">Safety / Form Caution:</strong> ${escapeHtml(ex.cautionNote)}</p>
      </div>

      ${ex.personalNotes ? `<div class="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-3 text-xs text-indigo-200"><strong>My Workout Notes:</strong> ${escapeHtml(ex.personalNotes)}</div>` : ''}

      <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
        ${ytId ? `
          <button type="button" data-action="open-player" data-id="${escapeHtml(ex.id)}" class="px-3.5 py-2 rounded-xl bg-[#FF0033] hover:bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition">
            <i data-lucide="play" class="w-3.5 h-3.5"></i>
            <span>Watch Inline Demo</span>
          </button>
        ` : ''}
        ${ex.youtubeUrl ? `
          <a href="${safeExternalUrl(ex.youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl bg-[#161A26] hover:bg-[#1E2434] border border-[#23293A] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition">
            <span>Find Form Video on YouTube</span>
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
          </a>
        ` : ''}
      </div>
    </div>
  `;

  document.getElementById('exercise-modal').classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export function closeExerciseModal() {
  stopModalTimer();
  document.getElementById('exercise-modal')?.classList.add('hidden');
}

// ============================================================================
// 5. Unified Add / Edit Item & Personal Notes Modal
// ============================================================================
let selectedScheduleDays = new Set();

export function setEditorMediaType(type, preserveCategory = false) {
  appState.editorMediaType = type;
  const styles = {
    video: 'bg-[#FF0033] text-white',
    book: 'bg-amber-500 text-slate-950',
    podcast: 'bg-emerald-500 text-slate-950',
    remedy: 'bg-teal-500 text-slate-950',
    exercise: 'bg-sky-500 text-slate-950'
  };

  ['video', 'book', 'podcast', 'remedy', 'exercise'].forEach(t => {
    const btn = document.getElementById(`editor-type-${t}`);
    if (btn) {
      btn.className = `py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition ${
        t === type ? styles[t] : 'text-slate-400 hover:text-white'
      }`;
    }
  });

  // Refresh category select scoped to pillar
  const catSel = document.getElementById('editor-category');
  const prevCat = catSel?.value;
  const pillar = getPillarForMediaType(type);
  const cats = getAllCategoryNames(pillar);
  if (catSel) {
    const options = preserveCategory && prevCat ? [...new Set([...cats, prevCat])] : cats;
    catSel.innerHTML = options.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (preserveCategory && prevCat) catSel.value = prevCat;
    else if (cats.includes(appState.activeCategory)) catSel.value = appState.activeCategory;
  }

  // Labels
  const titleLabels = {
    video: 'Video Title *',
    book: 'Book Title *',
    podcast: 'Podcast Episode / Show Title *',
    remedy: 'DIY Remedy Name *',
    exercise: 'Exercise / Routine Name *'
  };
  const channelLabels = {
    video: 'Creator / Channel',
    book: 'Author',
    podcast: 'Podcast Show / Host',
    remedy: 'Source / Creator (IG, YT, Family)',
    exercise: 'Coach / Source'
  };
  document.getElementById('editor-title-label').textContent = titleLabels[type] || 'Title *';
  document.getElementById('editor-channel-label').textContent = channelLabels[type] || 'Creator / Source';

  // Toggle type-specific sections
  document.getElementById('editor-url-wrap').classList.toggle('hidden', type === 'book');
  document.getElementById('editor-fetch-url-btn')?.classList.toggle('hidden', type === 'remedy' || type === 'book');
  document.getElementById('editor-image-wrap').classList.toggle('hidden', type !== 'remedy' && type !== 'exercise');
  document.getElementById('editor-book-wrap').classList.toggle('hidden', type !== 'book');
  document.getElementById('editor-remedy-wrap').classList.toggle('hidden', type !== 'remedy');
  document.getElementById('editor-exercise-wrap').classList.toggle('hidden', type !== 'exercise');

  document.getElementById('editor-url-label').textContent =
    type === 'remedy'
      ? 'Source Reel / Recipe URL (Optional)'
      : (type === 'exercise'
        ? 'YouTube Form Demo URL or Video ID (Optional)'
        : (type === 'podcast' ? 'YouTube / Episode URL (Optional)' : 'YouTube URL or Video ID'));

  // Status options adapted per type
  const statusSel = document.getElementById('editor-status');
  if (statusSel) {
    const curVal = statusSel.value || 'todo';
    const showInProg = supportsInProgressStatus(type);
    statusSel.innerHTML = `
      <option value="todo">${escapeHtml(getStatusMeta(type, 'todo').label)}</option>
      ${showInProg ? `<option value="in_progress">${escapeHtml(getStatusMeta(type, 'in_progress').label)}</option>` : ''}
      <option value="done">${escapeHtml(getStatusMeta(type, 'done').label)}</option>
    `;
    statusSel.value = (!showInProg && curVal === 'in_progress') ? 'todo' : curVal;
  }
}

export function toggleEditorScheduleDay(day) {
  if (selectedScheduleDays.has(day)) selectedScheduleDays.delete(day);
  else selectedScheduleDays.add(day);
  renderEditorScheduleDays();
}

function renderEditorScheduleDays() {
  document.querySelectorAll('[data-action="toggle-schedule-day"]').forEach(btn => {
    const d = btn.dataset.day;
    btn.classList.toggle('day-chip-active', selectedScheduleDays.has(d));
  });
}

let editorUrlFetchSeq = 0;

function clearEditorUrlPreview() {
  const preview = document.getElementById('editor-url-preview');
  if (!preview) return;
  preview.classList.add('hidden');
  preview.innerHTML = '';
}

function renderEditorUrlPreview(ytId, title = '', channel = '', loading = false) {
  const preview = document.getElementById('editor-url-preview');
  if (!preview) return;
  if (!ytId) {
    clearEditorUrlPreview();
    return;
  }

  const dup = appState.items.find(it => it.youtubeId === ytId && it.id !== appState.editingItemId);
  const thumb = `https://i.ytimg.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`;

  preview.classList.remove('hidden');
  preview.innerHTML = `
    <img src="${thumb}" alt="" class="w-24 aspect-video rounded-lg object-cover border border-[#23293A] bg-black shrink-0" />
    <div class="min-w-0 flex-1 space-y-0.5">
      <div class="flex items-center gap-2">
        <p class="text-xs font-semibold text-white truncate">${loading ? 'Fetching YouTube details...' : escapeHtml(title || `YouTube Video (${ytId})`)}</p>
        ${dup ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-semibold shrink-0">Already in Vault</span>` : ''}
      </div>
      <p class="text-[11px] text-sky-300 truncate">${loading ? `Video ID: ${escapeHtml(ytId)}` : escapeHtml(channel || 'YouTube Creator')}</p>
    </div>
  `;
}

export async function fetchEditorUrlMetadata({ silent = false, overwriteExisting = true } = {}) {
  const urlInput = document.getElementById('editor-url');
  const fetchBtn = document.getElementById('editor-fetch-url-btn');
  const rawUrl = urlInput?.value.trim() || '';
  const ytId = extractYouTubeId(rawUrl);

  if (!ytId) {
    clearEditorUrlPreview();
    if (!silent) {
      showToast('Paste a valid YouTube link (watch, youtu.be, Shorts, or 11-char ID) first.', 'warning');
    }
    return;
  }

  const seq = ++editorUrlFetchSeq;
  renderEditorUrlPreview(ytId, '', '', true);

  if (fetchBtn) {
    fetchBtn.disabled = true;
    fetchBtn.classList.add('opacity-60');
  }

  try {
    const meta = await lookupYouTubeVideo(ytId);
    if (seq !== editorUrlFetchSeq) return;

    if (meta?.resolved && meta.title) {
      renderEditorUrlPreview(ytId, meta.title, meta.channel, false);
      const titleEl = document.getElementById('editor-title');
      const channelEl = document.getElementById('editor-channel');
      const catEl = document.getElementById('editor-category');

      if (titleEl && (overwriteExisting || !titleEl.value.trim())) {
        titleEl.value = meta.title;
      }
      if (channelEl && (overwriteExisting || !channelEl.value.trim())) {
        channelEl.value = meta.channel;
      }
      if (catEl && !appState.editingItemId) {
        const suggestedCat = classifyTopicLocally(`${meta.title} ${meta.channel}`, appState.editorMediaType);
        if ([...catEl.options].some(o => o.value === suggestedCat)) {
          catEl.value = suggestedCat;
        }
      }
      if (!silent) {
        showToast('Auto-filled video title, channel & category!', 'success');
      }
    } else {
      renderEditorUrlPreview(ytId, document.getElementById('editor-title')?.value.trim(), document.getElementById('editor-channel')?.value.trim(), false);
      if (!silent) {
        showToast('Valid YouTube link detected, but metadata could not be fetched automatically. Enter a title below.', 'info');
      }
    }
  } finally {
    if (fetchBtn) {
      fetchBtn.disabled = false;
      fetchBtn.classList.remove('opacity-60');
    }
  }
}

export function openItemEditorModal(itemId = null) {
  // Close any open detail modals first
  closeBookModal();
  closeRemedyModal();
  closeExerciseModal();
  closePlayerModal();

  const existing = itemId ? appState.items.find(i => i.id === itemId) : null;
  appState.editingItemId = existing ? existing.id : null;

  document.getElementById('editor-modal-title').textContent = existing ? 'Edit Vault Item & Notes' : 'Add Item to Vault';
  document.getElementById('editor-save-btn').textContent = existing ? 'Save Changes' : 'Save to Vault';

  const defaultType = existing
    ? existing.mediaType
    : (['video', 'book', 'podcast', 'remedy', 'exercise'].includes(appState.activeMediaTab) ? appState.activeMediaTab : 'video');

  setEditorMediaType(defaultType, false);

  document.getElementById('editor-title').value = existing?.title || '';
  document.getElementById('editor-channel').value = existing?.channel || '';
  document.getElementById('editor-summary').value = existing?.summary || '';
  document.getElementById('editor-notes').value = existing?.personalNotes || '';
  document.getElementById('editor-tags').value = (existing?.tags || []).join(', ');
  document.getElementById('editor-rating').value = String(existing?.personalRating || 0);
  document.getElementById('editor-status').value = existing?.status || 'todo';

  const catSel = document.getElementById('editor-category');
  if (existing?.category && catSel) {
    if (![...catSel.options].some(o => o.value === existing.category)) {
      const opt = document.createElement('option');
      opt.value = existing.category;
      opt.textContent = existing.category;
      catSel.appendChild(opt);
    }
    catSel.value = existing.category;
  }

  document.getElementById('editor-url').value =
    existing?.mediaType === 'remedy' ? (existing?.sourceUrl || '') : (existing?.youtubeUrl || '');
  document.getElementById('editor-image-url').value = existing?.imageUrl || '';
  document.getElementById('editor-isbn').value = existing?.isbn || '';

  // Remedy fields
  document.getElementById('editor-remedy-target').value = existing?.remedyTarget || 'hair';
  document.getElementById('editor-remedy-frequency').value = existing?.frequency || '2x per week';
  document.getElementById('editor-remedy-prep').value = existing?.prepTimeMin || 5;
  document.getElementById('editor-remedy-apply').value = existing?.applicationTimeMin || 20;
  document.getElementById('editor-remedy-ingredients').value = formatIngredientsText(existing?.ingredients);
  document.getElementById('editor-remedy-steps').value = (existing?.steps || []).join('\n');
  document.getElementById('editor-remedy-suitable').value = (existing?.suitableFor || []).join(', ');
  document.getElementById('editor-remedy-avoid').value = (existing?.avoidIf || []).join(', ');
  document.getElementById('editor-remedy-safety').value = existing?.safetyNote || 'Patch-test behind ear 24 hours before first full use.';

  // Exercise fields
  document.getElementById('editor-ex-domain').value = existing?.exerciseDomain || 'gym';
  document.getElementById('editor-ex-target').value = existing?.targetArea || '';
  document.getElementById('editor-ex-difficulty').value = existing?.difficulty || 'beginner';
  document.getElementById('editor-ex-equipment').value = (existing?.equipment || []).join(', ');
  document.getElementById('editor-ex-sets').value = existing?.sets || 3;
  document.getElementById('editor-ex-reps').value = existing?.repsOrDuration || '10–12 reps';
  document.getElementById('editor-ex-rest').value = existing?.restSeconds ?? 60;
  document.getElementById('editor-ex-frequency').value = existing?.frequency || '2x per week';
  document.getElementById('editor-ex-steps').value = (existing?.steps || []).join('\n');
  document.getElementById('editor-ex-cues').value = (existing?.formCues || []).join('\n');
  document.getElementById('editor-ex-caution').value = existing?.cautionNote || '';

  selectedScheduleDays = new Set(existing?.scheduleDays || []);
  renderEditorScheduleDays();

  if (existing?.youtubeId) {
    renderEditorUrlPreview(existing.youtubeId, existing.title, existing.channel, false);
  } else {
    clearEditorUrlPreview();
  }

  document.getElementById('item-editor-modal').classList.remove('hidden');
  const focusTarget = (!existing && defaultType === 'video') ? 'editor-url' : 'editor-title';
  setTimeout(() => document.getElementById(focusTarget)?.focus(), 50);
}

export function closeItemEditorModal() {
  document.getElementById('item-editor-modal')?.classList.add('hidden');
  appState.editingItemId = null;
}

export async function saveEditorItem() {
  const mType = appState.editorMediaType;
  const title = document.getElementById('editor-title').value.trim();
  if (!title) {
    showToast('Please enter a title.', 'warning');
    return;
  }

  const channel = document.getElementById('editor-channel').value.trim();
  const category = document.getElementById('editor-category').value;
  const summary = document.getElementById('editor-summary').value.trim() || 'Saved to ReelVault.';
  const personalNotes = document.getElementById('editor-notes').value.trim();
  const tags = parseCommaList(document.getElementById('editor-tags').value);
  const personalRating = Number(document.getElementById('editor-rating').value) || 0;
  const status = document.getElementById('editor-status').value || 'todo';

  const payload = {
    mediaType: mType,
    title,
    channel,
    category,
    summary,
    personalNotes,
    tags,
    personalRating,
    status,
    imageUrl: document.getElementById('editor-image-url')?.value.trim() || '',
    watched: status === 'done'
  };

  if (mType === 'book') {
    const isbn = document.getElementById('editor-isbn').value.trim();
    const saveBtn = document.getElementById('editor-save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Fetching Open Library...';
    const existing = appState.editingItemId ? appState.items.find(i => i.id === appState.editingItemId) : null;
    if (!existing || existing.title !== title || existing.isbn !== isbn) {
      const meta = await lookupOpenLibraryBook(title, channel, isbn);
      Object.assign(payload, meta);
      if (!payload.channel && meta.resolvedAuthor) payload.channel = meta.resolvedAuthor;
    } else if (isbn) {
      payload.isbn = isbn;
    }
    saveBtn.disabled = false;
    saveBtn.textContent = appState.editingItemId ? 'Save Changes' : 'Save to Vault';
  } else if (mType === 'remedy') {
    const rawUrl = document.getElementById('editor-url').value.trim();
    payload.sourceUrl = rawUrl;
    payload.remedyTarget = document.getElementById('editor-remedy-target').value;
    payload.frequency = document.getElementById('editor-remedy-frequency').value.trim() || '1–2x per week';
    payload.prepTimeMin = Number(document.getElementById('editor-remedy-prep').value) || 5;
    payload.applicationTimeMin = Number(document.getElementById('editor-remedy-apply').value) || 15;
    payload.ingredients = parseIngredientsText(document.getElementById('editor-remedy-ingredients').value);
    payload.steps = parseLinesList(document.getElementById('editor-remedy-steps').value);
    payload.suitableFor = parseCommaList(document.getElementById('editor-remedy-suitable').value);
    payload.avoidIf = parseCommaList(document.getElementById('editor-remedy-avoid').value);
    payload.safetyNote = document.getElementById('editor-remedy-safety').value.trim();
    payload.patchTestRequired = true;
  } else if (mType === 'exercise') {
    const rawUrl = document.getElementById('editor-url').value.trim();
    const ytId = extractYouTubeId(rawUrl);
    payload.youtubeId = ytId || null;
    payload.youtubeUrl = ytId
      ? `https://www.youtube.com/watch?v=${ytId}`
      : (rawUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} proper form`)}`);
    payload.exerciseDomain = document.getElementById('editor-ex-domain').value;
    payload.targetArea = document.getElementById('editor-ex-target').value.trim() || (payload.exerciseDomain === 'hair_scalp' ? 'Scalp Circulation' : 'Full Body');
    payload.difficulty = document.getElementById('editor-ex-difficulty').value;
    payload.equipment = parseCommaList(document.getElementById('editor-ex-equipment').value);
    payload.sets = Number(document.getElementById('editor-ex-sets').value) || 3;
    payload.repsOrDuration = document.getElementById('editor-ex-reps').value.trim() || '10–12 reps';
    payload.restSeconds = Number(document.getElementById('editor-ex-rest').value) || 0;
    payload.frequency = document.getElementById('editor-ex-frequency').value.trim() || '2x per week';
    payload.scheduleDays = [...selectedScheduleDays];
    payload.steps = parseLinesList(document.getElementById('editor-ex-steps').value);
    payload.formCues = parseLinesList(document.getElementById('editor-ex-cues').value);
    payload.cautionNote = document.getElementById('editor-ex-caution').value.trim();
  } else {
    const rawUrl = document.getElementById('editor-url').value.trim();
    const ytId = extractYouTubeId(rawUrl);
    payload.youtubeId = ytId || null;
    payload.youtubeUrl = ytId
      ? `https://www.youtube.com/watch?v=${ytId}`
      : (rawUrl && /^https?:\/\//.test(rawUrl)
        ? rawUrl
        : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${channel}`)}`);
  }

  if (appState.editingItemId) {
    await updateItemById(appState.editingItemId, payload);
    showToast('Updated item & notes!', 'success');
  } else {
    payload.sourceReelTag = 'Manual Entry';
    payload.createdAt = Date.now();
    await persistItem(payload);
    showToast(`Added ${mType} to your Vault!`, 'success');
  }

  closeItemEditorModal();
}

// ============================================================================
// 6. Category, API Key & Backup Modals
// ============================================================================
export function openCategoryModal() {
  document.getElementById('new-category-input').value = '';
  const pillarSel = document.getElementById('new-category-pillar');
  if (pillarSel) {
    pillarSel.value = appState.activeMediaTab === 'remedy'
      ? 'remedy'
      : (appState.activeMediaTab === 'exercise' ? 'exercise' : 'growth');
  }
  document.getElementById('category-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('new-category-input')?.focus(), 50);
}

export function closeCategoryModal() {
  document.getElementById('category-modal')?.classList.add('hidden');
}

export async function createNewCategory(onCreated) {
  const name = document.getElementById('new-category-input').value.trim();
  const pillar = document.getElementById('new-category-pillar')?.value || 'growth';
  if (!name) {
    showToast('Enter a category name first.', 'warning');
    return;
  }
  await persistCategory(name, pillar);
  appState.activeCategory = name;
  closeCategoryModal();
  if (onCreated) onCreated();
  showToast(`Created category "${name}"`, 'success');
}

export function openApiKeyModal() {
  const existing = localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  document.getElementById('gemini-apikey-input').value = existing;
  document.getElementById('apikey-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('gemini-apikey-input')?.focus(), 50);
}

export function closeApiKeyModal() {
  document.getElementById('apikey-modal')?.classList.add('hidden');
}

export function saveCustomApiKey() {
  const val = document.getElementById('gemini-apikey-input').value.trim();
  if (!val) {
    showToast('Please enter a valid Gemini API key.', 'warning');
    return;
  }
  localStorage.setItem(STORAGE_KEYS.API_KEY, val);
  updateApiKeyIndicator();
  closeApiKeyModal();
  showToast('Gemini API key saved to browser!', 'success');
}

export function clearCustomApiKey() {
  localStorage.removeItem(STORAGE_KEYS.API_KEY);
  document.getElementById('gemini-apikey-input').value = '';
  updateApiKeyIndicator();
  closeApiKeyModal();
  showToast('Cleared saved API key.', 'info');
}

export function openBackupModal() {
  const readmeBox = document.getElementById('github-readme-text');
  if (readmeBox) readmeBox.value = GITHUB_README_CONTENT;
  const resetSummary = document.getElementById('reset-confirm-summary');
  if (resetSummary) {
    const { videos, books, podcasts, remedies, exercises } = appState.starterPacks;
    resetSummary.textContent = `Replace your current library with the ${videos.length} starter videos, ${books.length} books, ${podcasts.length} podcasts, ${remedies.length} DIY remedies, and ${exercises.length} exercises?`;
  }
  toggleResetConfirm(false);
  document.getElementById('backup-modal').classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

export function closeBackupModal() {
  document.getElementById('backup-modal')?.classList.add('hidden');
}

export function toggleResetConfirm(show) {
  const box = document.getElementById('reset-confirm-box');
  if (!box) return;
  box.classList.toggle('hidden', !show);
}

export async function copyReadmeToClipboard() {
  const textarea = document.getElementById('github-readme-text');
  if (!textarea) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(textarea.value);
    } else {
      textarea.select();
      document.execCommand('copy');
    }
    showToast('Copied GitHub README.md to clipboard!', 'success');
  } catch (_) {
    showToast('Select and copy the README text manually.', 'warning');
  }
}

export function closeAllModals() {
  closePlayerModal();
  closeBookModal();
  closeRemedyModal();
  closeExerciseModal();
  closeItemEditorModal();
  closeCategoryModal();
  closeApiKeyModal();
  closeBackupModal();
}
