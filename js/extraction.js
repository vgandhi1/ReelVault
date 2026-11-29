// ============================================================================
// AI Extraction Studio (Gemini Multimodal + Smart Offline Text Parser)
// Supports Videos, Books, Podcasts, DIY Remedies (Hair/Face), & Exercises
// ============================================================================
import {
  appState,
  STORAGE_KEYS,
  VALID_MEDIA_TYPES,
  getAllCategoryNames,
  normalizeItem
} from './state.js';
import {
  escapeHtml,
  safeExternalUrl,
  extractYouTubeId,
  buildBookLinks,
  parseIngredientsText,
  showToast
} from './utils.js';
import { lookupOpenLibraryBook, lookupYouTubeVideo } from './enrichment.js';
import { persistItem, persistCategory } from './storage.js';

let hooks = {
  onOpenApiKeyModal: () => {},
  onSelectMediaTab: () => {}
};

export function setExtractionHooks(newHooks) {
  hooks = { ...hooks, ...newHooks };
}

export function getEffectiveGeminiApiKey() {
  try {
    return localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function updateApiKeyIndicator() {
  const btnLabel = document.getElementById('api-key-btn-label');
  if (!btnLabel) return;
  const hasCustomKey = Boolean(getEffectiveGeminiApiKey());
  btnLabel.textContent = hasCustomKey ? 'API Key Saved' : 'API Key';
}

async function callGeminiWithBackoff(payload, maxRetries = 3) {
  const apiKey = getEffectiveGeminiApiKey();
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty model response');
      return JSON.parse(rawText);
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await new Promise(res => setTimeout(res, delay));
      delay *= 2;
    }
  }
}

export function classifyTopicLocally(text, mediaType = 'video') {
  const lower = String(text || '').toLowerCase();

  if (mediaType === 'remedy') {
    if (/face|skin|glow|acne|pimple|pore|turmeric|besan|ubtan|honey|oat|cucumber|toner|tan|dark spot|kaolin|clay|lip|under eye/.test(lower)) {
      return 'Face & Skin';
    }
    return 'Hair Remedies';
  }

  if (mediaType === 'exercise') {
    if (/scalp|balayam|nail rub|hair exercise|hair fall|inversion|headstand|neck release|chin tuck|pranayama|anulom|breathing|temple|galea/.test(lower)) {
      return 'Hair & Scalp Exercises';
    }
    return 'Gym Fitness';
  }

  // Auto / multi-domain classification
  if (/scalp massage|balayam|nail rub|inversion.*hair|hair exercise/.test(lower)) return 'Hair & Scalp Exercises';
  if (/hair mask|rosemary|castor|fenugreek|methi|onion juice|rice water|amla|hibiscus|dandruff|hair oil|scalp rinse/.test(lower)) return 'Hair Remedies';
  if (/face mask|skincare|turmeric|besan|ubtan|colloidal oat|dark spot|toner|kaolin|pore|glass skin|glow pack/.test(lower)) return 'Face & Skin';
  if (/workout|gym|bench press|squat|deadlift|hypertrophy|push day|pull day|leg day|dumbbell|barbell|face pull|plank|core circuit/.test(lower)) return 'Gym Fitness';
  if (/focus|dopamine|procrastinat|attention|deep work|distract|study|concentrat/.test(lower)) return 'Deep Focus';
  if (/motivat|grit|discipline|mindset|hard work|inspire|goggins|success|habit|money|wealth/.test(lower)) return 'Motivational';
  if (/food|diet|nutrition|protein|sleep|fasting|health|calorie|sugar|gut|outlive|longevity/.test(lower)) return 'Food & Diet';
  if (/speak|voice|charisma|presentation|body language|stage|vocal|audience|negotiat|supercommunicator/.test(lower)) return 'Public Speaking';
  if (/time|system|routine|schedule|goal|atomic|productiv|weeks/.test(lower)) return 'Time & Systems';
  if (/think|mental model|clarity|decision|communicat|leader|logic|stoic|bets/.test(lower)) return 'Clear Thinking';
  return 'Deep Focus';
}

function detectMediaTypeLocally(lowerLine, urlId, targetMode) {
  if (targetMode && targetMode !== 'auto') return targetMode;
  if (/\(remedy\)|hair mask|face mask|diy remedy|rosemary|fenugreek|methi|rice water|ubtan|besan|kaolin|acv rinse|amla|hibiscus|toner|aloe.*mask|honey.*oat/i.test(lowerLine)) {
    return 'remedy';
  }
  if (/\(exercise\)|\(workout\)|workout|gym|dumbbell|barbell|rdl|squat|bench press|face pull|dead bug|sets?\b|reps?\b|scalp massage|balayam|inversion|chin tuck|anulom vilom/i.test(lowerLine)) {
    return 'exercise';
  }
  if (/podcast|episode|spotify|apple podcasts|huberman lab|tim ferriss/i.test(lowerLine)) {
    return 'podcast';
  }
  if (/\(book\)|book:|isbn|kindle|\sby\s/i.test(lowerLine) && !urlId && !/youtube|tedx|ted\b/i.test(lowerLine)) {
    return 'book';
  }
  return 'video';
}

function getEffectiveExtractMode() {
  const sel = document.getElementById('extract-target-select')?.value || 'active';
  if (sel === 'active') {
    if (appState.activeMediaTab === 'all' || appState.activeMediaTab === 'routine') return 'auto';
    return appState.activeMediaTab;
  }
  return sel;
}

export function smartOfflineTextExtract(rawText, contextNote, targetMode = 'auto') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return [];

  // Special case: single structured DIY remedy block with "Ingredients:" and "Steps:"
  if (/ingredients\s*:/i.test(trimmed) && (targetMode === 'remedy' || targetMode === 'auto')) {
    const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const title = lines[0].replace(/^(?:title|remedy)\s*:\s*/i, '').replace(/^["“]|["”]$/g, '').trim();
    const ingIdx = lines.findIndex(l => /^ingredients\s*:/i.test(l));
    const stepsIdx = lines.findIndex(l => /^(?:steps|method|directions|how to)\s*:/i.test(l));
    const freqLine = lines.find(l => /^frequency\s*:/i.test(l));

    const ingLines = ingIdx !== -1
      ? lines.slice(ingIdx + 1, stepsIdx > ingIdx ? stepsIdx : lines.length).filter(l => !/^frequency\s*:/i.test(l))
      : [];
    const stepLines = stepsIdx !== -1
      ? lines.slice(stepsIdx + 1).filter(l => !/^frequency\s*:/i.test(l))
      : [];

    const category = classifyTopicLocally(`${title} ${trimmed}`, 'remedy');
    return [{
      mediaType: 'remedy',
      remedyTarget: category === 'Face & Skin' ? 'face' : 'hair',
      title: title || 'DIY Remedy',
      channel: contextNote || 'Offline Recipe Extract',
      category,
      summary: `DIY ${category === 'Face & Skin' ? 'face/skin' : 'hair'} remedy extracted from pasted notes.`,
      ingredients: parseIngredientsText(ingLines.join('\n')),
      steps: stepLines.map(s => s.replace(/^(?:\d+[\.\)\-:]|[\-\*\•])\s*/, '')),
      frequency: freqLine ? freqLine.replace(/^frequency\s*:\s*/i, '').trim() : '1–2x per week',
      sourceReelTag: contextNote || 'Offline Remedy Extract'
    }];
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];
  const listLineRegex = /^(?:\d+[\.\)\-:]|[\-\*\•])\s*(.+)$/;
  const allCats = getAllCategoryNames();

  for (const line of lines) {
    const match = line.match(listLineRegex);
    const urlId = extractYouTubeId(line);
    if (!match && !urlId && lines.length > 2) continue;

    let content = match ? match[1] : line;
    const lowerLine = content.toLowerCase();

    let explicitCat = null;
    const catParen = content.match(/\(([^)]+)\)\s*$/);
    if (catParen) {
      const candidate = catParen[1].trim();
      const foundCat = allCats.find(c => c.toLowerCase() === candidate.toLowerCase());
      if (foundCat) {
        explicitCat = foundCat;
        content = content.replace(/\(([^)]+)\)\s*$/, '').trim();
      }
    }

    const mediaType = detectMediaTypeLocally(lowerLine, urlId, targetMode);
    content = content.replace(/\((book|video|podcast|remedy|exercise|workout)\)/ig, '').trim();

    let title = content;
    let channel = {
      book: 'Unknown Author',
      podcast: 'Podcast Show',
      remedy: 'DIY Remedy Creator',
      exercise: 'Fitness Coach',
      video: 'YouTube Creator'
    }[mediaType];

    // Extract optional sets x reps or duration from exercise lines
    let sets = 3;
    let repsOrDuration = '10–12 reps';
    let ingredients = [];
    let frequency = '2x per week';

    if (mediaType === 'exercise') {
      const setsRepsMatch = content.match(/(\d+)\s*[x×]\s*([\d\-–]+\s*(?:reps?|mins?|min|sec|s)?)/i);
      const minsMatch = content.match(/(\d+(?:\s*[-–]\s*\d+)?\s*(?:mins?|minutes?))/i);
      if (setsRepsMatch) {
        sets = Number(setsRepsMatch[1]) || 3;
        repsOrDuration = setsRepsMatch[2].trim();
      } else if (minsMatch) {
        sets = 1;
        repsOrDuration = minsMatch[1].trim();
      }
    }

    const byMatch = content.match(/^["“]?(.+?)["”]?\s+(?:by|—|–|-|\|)\s+(.+)$/i);
    if (byMatch) {
      title = byMatch[1].replace(/^["“]|["”]$/g, '').trim();
      const rhs = byMatch[2].trim();
      if (mediaType === 'remedy' && /\+|,/.test(rhs)) {
        // e.g. "Rosemary Scalp Oil — 2 tbsp jojoba + 4 drops rosemary (2x/week)"
        ingredients = rhs
          .split(/\+|,/)
          .map(p => p.trim())
          .filter(Boolean)
          .map(p => parseIngredientsText(p)[0])
          .filter(Boolean);
        channel = contextNote || 'DIY Remedy Reel';
      } else if (mediaType === 'exercise' && /reps?|mins?|sets?|daily|week/i.test(rhs)) {
        channel = contextNote || 'Workout Reel';
        if (/daily/i.test(rhs)) frequency = 'Daily';
      } else {
        channel = rhs;
      }
    } else {
      title = content.replace(/^["“]|["”]$/g, '').trim();
    }

    if (title.length < 4) continue;

    const category = explicitCat || classifyTopicLocally(`${title} ${channel} ${contextNote}`, mediaType);
    const draft = {
      mediaType,
      title,
      channel,
      category,
      summary: `Extracted from pasted text${contextNote ? ` (${contextNote})` : ''}.`,
      sourceReelTag: contextNote || 'Offline Text Extract',
      youtubeId: urlId || null
    };

    if (mediaType === 'remedy') {
      draft.remedyTarget = category === 'Face & Skin' ? 'face' : 'hair';
      draft.ingredients = ingredients;
      draft.frequency = frequency;
    } else if (mediaType === 'exercise') {
      draft.exerciseDomain = category === 'Hair & Scalp Exercises' ? 'hair_scalp' : 'gym';
      draft.sets = sets;
      draft.repsOrDuration = repsOrDuration;
      draft.frequency = draft.exerciseDomain === 'hair_scalp' ? 'Daily' : frequency;
    }

    items.push(draft);
  }

  return items;
}

function parseVideoLinksFromText(rawText) {
  const tokens = String(rawText || '')
    .split(/[\r\n\s,]+/)
    .map(t => t.trim())
    .filter(Boolean);

  const seenIds = new Set();
  const seenUrls = new Set();
  const entries = [];

  for (const token of tokens) {
    const cleanToken = token.replace(/^[<("']+|[>)"';.]+$/g, '');
    const ytId = extractYouTubeId(cleanToken);
    if (ytId) {
      if (!seenIds.has(ytId)) {
        seenIds.add(ytId);
        entries.push({ kind: 'youtube', youtubeId: ytId, rawUrl: `https://www.youtube.com/watch?v=${ytId}` });
      }
    } else if (/^https?:\/\//i.test(cleanToken)) {
      if (!seenUrls.has(cleanToken)) {
        seenUrls.add(cleanToken);
        entries.push({ kind: 'external', youtubeId: null, rawUrl: cleanToken });
      }
    }
  }
  return entries;
}

let linkPreviewSeq = 0;

export async function previewPastedVideoLinks() {
  const input = document.getElementById('reel-link-input');
  const previewEl = document.getElementById('link-live-preview');
  if (!input || !previewEl) return;

  const entries = parseVideoLinksFromText(input.value);
  if (entries.length === 0) {
    previewEl.classList.add('hidden');
    previewEl.innerHTML = '';
    return;
  }

  const seq = ++linkPreviewSeq;
  const ytEntries = entries.filter(e => e.kind === 'youtube');

  if (entries.length > 1) {
    const existingIds = new Set(appState.items.map(it => it.youtubeId).filter(Boolean));
    const dupCount = ytEntries.filter(e => existingIds.has(e.youtubeId)).length;
    previewEl.classList.remove('hidden');
    previewEl.innerHTML = `
      <div class="w-10 h-10 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
        <i data-lucide="list-video" class="w-5 h-5"></i>
      </div>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold text-white">Detected ${entries.length} video links ready to fetch</p>
        <p class="text-[11px] text-slate-400">${ytEntries.length} YouTube link${ytEntries.length === 1 ? '' : 's'}${dupCount ? ` • <span class="text-amber-300">${dupCount} already in vault</span>` : ''}</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const single = entries[0];
  if (single.kind !== 'youtube') {
    previewEl.classList.remove('hidden');
    previewEl.innerHTML = `
      <div class="w-10 h-10 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
        <i data-lucide="globe" class="w-5 h-5"></i>
      </div>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold text-white truncate">${escapeHtml(single.rawUrl)}</p>
        <p class="text-[11px] text-slate-400">External video link detected — click Fetch to stage it in your vault.</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const alreadyExists = appState.items.some(it => it.youtubeId === single.youtubeId);
  const thumbUrl = `https://i.ytimg.com/vi/${single.youtubeId}/hqdefault.jpg`;

  previewEl.classList.remove('hidden');
  previewEl.innerHTML = `
    <img src="${thumbUrl}" alt="" class="w-24 aspect-video rounded-lg object-cover border border-[#23293A] shrink-0 bg-black" />
    <div class="min-w-0 flex-1">
      <p class="text-xs font-semibold text-slate-200 truncate">Fetching YouTube details...</p>
      <p class="text-[11px] font-mono text-slate-500">ID: ${escapeHtml(single.youtubeId)}</p>
    </div>
  `;

  const meta = await lookupYouTubeVideo(single.youtubeId);
  if (seq !== linkPreviewSeq) return;

  previewEl.innerHTML = `
    <img src="${safeExternalUrl(meta?.thumbnailUrl || thumbUrl)}" alt="" class="w-24 aspect-video rounded-lg object-cover border border-[#23293A] shrink-0 bg-black" />
    <div class="min-w-0 flex-1 space-y-0.5">
      <div class="flex items-center gap-2">
        <p class="text-xs sm:text-sm font-semibold text-white truncate">${escapeHtml(meta?.title || `YouTube Video (${single.youtubeId})`)}</p>
        ${alreadyExists ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-semibold shrink-0">Already in Vault</span>` : ''}
      </div>
      <p class="text-xs text-sky-300 truncate">${escapeHtml(meta?.channel || 'YouTube Creator')}</p>
      <p class="text-[11px] text-slate-500">Auto-category: <span class="text-slate-300">${escapeHtml(classifyTopicLocally(`${meta?.title || ''} ${meta?.channel || ''}`, 'video'))}</span></p>
    </div>
  `;
}

async function handleLinkExtract(contextNote, targetMode) {
  const inputEl = document.getElementById('reel-link-input');
  const rawLinks = inputEl?.value.trim() || '';
  const entries = parseVideoLinksFromText(rawLinks);

  if (entries.length === 0) {
    showToast('Please paste a valid YouTube URL (watch, youtu.be, Shorts, or video ID).', 'warning');
    return;
  }

  const loadingEl = document.getElementById('extraction-loading');
  const submitBtn = document.getElementById('extract-submit-btn');
  const trayEl = document.getElementById('extraction-results-tray');
  const stepTitle = document.getElementById('loading-step-title');
  const stepSub = document.getElementById('loading-step-sub');

  loadingEl.classList.remove('hidden');
  trayEl.classList.add('hidden');
  submitBtn.disabled = true;
  submitBtn.classList.add('opacity-60', 'cursor-not-allowed');
  stepTitle.textContent = `Fetching metadata for ${entries.length} video link${entries.length > 1 ? 's' : ''}...`;
  stepSub.textContent = 'Resolving title, channel, thumbnail & best matching category via YouTube oEmbed...';

  try {
    const resolvedType = (targetMode === 'podcast' || targetMode === 'exercise') ? targetMode : 'video';
    const existingIds = new Set(appState.items.map(it => it.youtubeId).filter(Boolean));
    let duplicateCount = 0;

    const drafts = await Promise.all(entries.map(async (entry, idx) => {
      if (entry.kind === 'youtube') {
        if (existingIds.has(entry.youtubeId)) duplicateCount++;
        const meta = await lookupYouTubeVideo(entry.youtubeId);
        const title = meta?.title || `YouTube Video (${entry.youtubeId})`;
        const channel = meta?.channel || 'YouTube Creator';
        const category = classifyTopicLocally(`${title} ${channel} ${contextNote}`, resolvedType);
        return {
          tempId: `draft-${Date.now()}-${idx}`,
          ...normalizeItem({
            mediaType: resolvedType,
            youtubeId: entry.youtubeId,
            youtubeUrl: `https://www.youtube.com/watch?v=${entry.youtubeId}`,
            title,
            channel,
            category,
            summary: `Saved from YouTube link by ${channel}.`,
            sourceReelTag: contextNote || 'YouTube Link'
          }, resolvedType)
        };
      }

      let hostLabel = 'Video Link';
      try {
        hostLabel = new URL(entry.rawUrl).hostname.replace(/^www\./, '');
      } catch (_) {}
      const category = classifyTopicLocally(`${contextNote} ${hostLabel}`, resolvedType);
      return {
        tempId: `draft-${Date.now()}-${idx}`,
        ...normalizeItem({
          mediaType: resolvedType,
          youtubeUrl: entry.rawUrl,
          sourceUrl: entry.rawUrl,
          title: contextNote || `Saved Video (${hostLabel})`,
          channel: hostLabel,
          category,
          summary: `Saved directly from external video link (${hostLabel}).`,
          sourceReelTag: contextNote || 'Video Link'
        }, resolvedType)
      };
    }));

    appState.extractedDrafts = drafts;
    renderExtractedDrafts();

    if (duplicateCount > 0) {
      showToast(
        `Fetched ${drafts.length} video${drafts.length > 1 ? 's' : ''} (${duplicateCount} already in your vault — review before saving).`,
        'warning'
      );
    } else {
      showToast(`Fetched ${drafts.length} video${drafts.length > 1 ? 's' : ''} from link! Review & click Save All.`, 'success');
    }
  } catch (err) {
    console.error('Link fetch error:', err);
    showToast('Could not fetch link metadata. You can still add it manually.', 'error');
  } finally {
    loadingEl.classList.add('hidden');
    submitBtn.disabled = false;
    submitBtn.classList.remove('opacity-60', 'cursor-not-allowed');
  }
}

export async function handleExtractSubmit() {
  const mode = appState.studioMode;
  const targetMode = getEffectiveExtractMode();
  const contextNote = document.getElementById('reel-context-input')?.value.trim() || '';

  if (mode === 'link') {
    await handleLinkExtract(contextNote, targetMode);
    return;
  }

  const parts = [];
  const availableCats = getAllCategoryNames();

  const typeDirective = targetMode === 'auto'
    ? `Determine whether each recommendation is a "video" (YouTube talk/video), "book" (book/reading list), "podcast" (podcast episode), "remedy" (DIY hair care or face/skin remedy), or "exercise" (gym fitness workout or hair/scalp circulation exercise).`
    : `Set "mediaType" to "${targetMode}" for every extracted item.`;

  const systemPrompt = `You are ReelVault AI, an expert curator that extracts personal growth recommendations (YouTube videos, books, podcasts), DIY hair & face remedies, and gym/hair-scalp exercises from Reels, Shorts, screenshots, bookshelf photos, or notes.
Analyze the input and extract EVERY recommended item mentioned or shown.
${typeDirective}
For each item:
- Set "mediaType" to "video", "book", "podcast", "remedy", or "exercise".
- Identify the exact or cleanest "title".
- Identify the creator, author, host, or source name in "channel".
- Pick the best matching category from: ${availableCats.join(', ')} (or suggest a concise 2-word category if none fit).
- Write a crisp 1-2 sentence "summary" explaining benefits or key takeaways.
- Set "sourceReelTag" summarizing the source (e.g., "${contextNote || 'Extracted Recommendation'}").
- If "mediaType" is "remedy": populate "remedyTarget" ("hair" or "face"), "ingredients" (array of {amount, name}), "steps" (array of concise steps), "frequency", "prepTimeMin", "applicationTimeMin", and "safetyNote" (patch-test / dilution reminder).
- If "mediaType" is "exercise": populate "exerciseDomain" ("gym" or "hair_scalp"), "targetArea", "difficulty" ("beginner"|"intermediate"|"advanced"), "equipment" (array), "sets" (number), "repsOrDuration", "restSeconds" (number), "frequency", "steps" (array), "formCues" (array), and "cautionNote".`;

  let rawTextForFallback = '';

  if (mode === 'video') {
    const vid = appState.uploadedMedia.video;
    if (!vid) {
      showToast('Please upload a Reel video file (.mp4/.mov) first.', 'warning');
      return;
    }
    parts.push({
      text: `Analyze this video (audio + on-screen text) and extract all recommended items, DIY remedies, or exercises. ${contextNote ? 'User note: ' + contextNote : ''}`
    });
    parts.push({ inlineData: { mimeType: vid.mimeType, data: vid.base64 } });
  } else if (mode === 'image') {
    const img = appState.uploadedMedia.image;
    if (!img) {
      showToast('Please upload a screenshot or photo first.', 'warning');
      return;
    }
    parts.push({
      text: `Read all text, book spines, ingredient lists, or workout plans in this image and extract every item. ${contextNote ? 'User note: ' + contextNote : ''}`
    });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  } else {
    const textVal = document.getElementById('reel-text-input')?.value.trim() || '';
    if (!textVal) {
      showToast('Please paste a Reel caption, DIY recipe, workout plan, or reading list.', 'warning');
      return;
    }
    rawTextForFallback = textVal;
    parts.push({
      text: `Extract all recommended items from this text:\n\n${textVal}\n\n${contextNote ? 'Source context: ' + contextNote : ''}`
    });
  }

  await executeAIExtraction(parts, systemPrompt, contextNote, rawTextForFallback, targetMode);
}

export async function runSampleExtraction(setStudioModeFn) {
  if (setStudioModeFn) setStudioModeFn('text');
  const tab = appState.activeMediaTab;
  const textEl = document.getElementById('reel-text-input');
  const ctxEl = document.getElementById('reel-context-input');

  if (tab === 'remedy') {
    textEl.value = `Latest 3 Viral DIY Hair & Face Remedies Worth Saving:
1. "Rosemary & Aloe Scalp Mist" — 1 cup distilled water + 2 tbsp aloe gel + 5 drops rosemary oil (Hair Remedies)
2. "Flaxseed Curl & Frizz Defining Gel" — 3 tbsp flaxseeds + 2 cups water + 1 tsp jojoba oil (Hair Remedies)
3. "Honey, Yogurt & Oatmeal Barrier Glow Mask" — 1 tbsp raw honey + 1 tbsp yogurt + 1 tbsp ground oats (Face & Skin)`;
    ctxEl.value = 'Sample DIY Remedies Reel';
  } else if (tab === 'exercise') {
    textEl.value = `4 High-ROI Gym & Scalp Exercises for Your Weekly Stack:
1. "Weighted Pull-Ups" — 3x8 reps for Lats & Upper Back (Gym Fitness)
2. "Seated Cable Row (Neutral Grip)" — 3x12 reps for Mid-Back Thickness (Gym Fitness)
3. "4-Minute Crown Pinch Scalp Massage" — 4 mins daily for scalp blood flow (Hair & Scalp Exercises)
4. "Seated Forward-Fold Scalp Stimulation" — 3 mins 3x/week for circulation (Hair & Scalp Exercises)`;
    ctxEl.value = 'Sample Fitness & Scalp Reel';
  } else if (tab === 'book') {
    textEl.value = `3 Books That Sharpen Focus & Decision-Making:
1. "Make It Stick" by Peter C. Brown (Deep Focus)
2. "The Almanack of Naval Ravikant" by Eric Jorgenson (Clear Thinking)
3. "Four Thousand Weeks" by Oliver Burkeman (Time & Systems)`;
    ctxEl.value = 'Sample BookTok Reading List';
  } else if (tab === 'podcast') {
    textEl.value = `3 High-Signal Podcast Episodes to Queue:
1. "How to Control Dopamine & Motivation" by Huberman Lab Podcast (Deep Focus)
2. "The Art of Asking Better Questions" by The Knowledge Project Podcast (Clear Thinking)
3. "Speaking With Confidence Under Pressure" by Think Fast, Talk Smart Podcast (Public Speaking)`;
    ctxEl.value = 'Sample Podcast Queue';
  } else {
    textEl.value = `POV: Upgrade your brain, communication & daily systems. Watch these 5 YouTube videos:
1. "Deep Work: How to Concentrate Without Distractions" by Cal Newport (Deep Focus)
2. "How to Speak So People Respect You Instantly" by Charisma on Command (Public Speaking)
3. "The Science of Nutrition, Protein & Longevity" by Dr. Layne Norton (Food & Diet)
4. "Think Fast, Talk Smart: Communication Techniques" by Stanford GSB (Clear Thinking)
5. "How to Build Systems That Make Success Automatic" by Ali Abdaal (Time & Systems)`;
    ctxEl.value = 'Sample 5-Video Upgrade Reel';
  }

  await handleExtractSubmit();
}

async function executeAIExtraction(parts, systemPrompt, contextNote, rawTextForFallback = '', targetMode = 'auto') {
  const loadingEl = document.getElementById('extraction-loading');
  const submitBtn = document.getElementById('extract-submit-btn');
  const trayEl = document.getElementById('extraction-results-tray');

  loadingEl.classList.remove('hidden');
  trayEl.classList.add('hidden');
  submitBtn.disabled = true;
  submitBtn.classList.add('opacity-60', 'cursor-not-allowed');

  const stepTitle = document.getElementById('loading-step-title');
  const stepSub = document.getElementById('loading-step-sub');
  stepTitle.textContent = 'Scanning content with Gemini Multimodal AI...';
  stepSub.textContent = 'Extracting titles, DIY ingredients, workout sets/reps, and categories...';

  const stepTimer = setTimeout(() => {
    stepTitle.textContent = 'Structuring items & enriching metadata...';
    stepSub.textContent = 'Resolving book covers, YouTube links, and safety notes...';
  }, 1500);

  const payload = {
    contents: [{ role: 'user', parts }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            mediaType: { type: 'STRING' },
            title: { type: 'STRING' },
            channel: { type: 'STRING' },
            category: { type: 'STRING' },
            summary: { type: 'STRING' },
            sourceReelTag: { type: 'STRING' },
            remedyTarget: { type: 'STRING' },
            ingredients: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  amount: { type: 'STRING' },
                  name: { type: 'STRING' }
                }
              }
            },
            steps: { type: 'ARRAY', items: { type: 'STRING' } },
            prepTimeMin: { type: 'INTEGER' },
            applicationTimeMin: { type: 'INTEGER' },
            frequency: { type: 'STRING' },
            safetyNote: { type: 'STRING' },
            exerciseDomain: { type: 'STRING' },
            targetArea: { type: 'STRING' },
            difficulty: { type: 'STRING' },
            equipment: { type: 'ARRAY', items: { type: 'STRING' } },
            sets: { type: 'INTEGER' },
            repsOrDuration: { type: 'STRING' },
            restSeconds: { type: 'INTEGER' },
            formCues: { type: 'ARRAY', items: { type: 'STRING' } },
            cautionNote: { type: 'STRING' }
          },
          required: ['mediaType', 'title', 'channel', 'category', 'summary', 'sourceReelTag']
        }
      }
    }
  };

  try {
    let extracted = null;
    let usedOfflineFallback = false;

    try {
      if (!getEffectiveGeminiApiKey()) throw new Error('No API key');
      extracted = await callGeminiWithBackoff(payload);
    } catch (apiErr) {
      if (rawTextForFallback) {
        extracted = smartOfflineTextExtract(rawTextForFallback, contextNote, targetMode);
        usedOfflineFallback = true;
      } else {
        throw apiErr;
      }
    }

    clearTimeout(stepTimer);

    if (!Array.isArray(extracted) || extracted.length === 0) {
      showToast('No items were detected. Try formatting items as a numbered list or "Ingredients: / Steps:" block.', 'warning');
      return;
    }

    const normalizedDrafts = extracted.map((item, idx) => {
      const itemType = VALID_MEDIA_TYPES.includes(item.mediaType)
        ? item.mediaType
        : (targetMode === 'auto' ? 'video' : targetMode);
      return {
        tempId: `draft-${Date.now()}-${idx}`,
        ...normalizeItem({
          ...item,
          mediaType: itemType,
          sourceReelTag: contextNote || item.sourceReelTag || 'Extracted Item'
        }, itemType)
      };
    });

    await Promise.all(normalizedDrafts.map(async d => {
      if (d.mediaType === 'book') {
        const meta = await lookupOpenLibraryBook(d.title, d.channel);
        Object.assign(d, meta);
        if ((!d.channel || d.channel === 'Unknown Author') && meta.resolvedAuthor) {
          d.channel = meta.resolvedAuthor;
        }
      } else if (d.youtubeId && (/^https?:\/\//i.test(d.title) || d.title === d.youtubeId)) {
        const ytMeta = await lookupYouTubeVideo(d.youtubeId);
        if (ytMeta?.title) {
          d.title = ytMeta.title;
          if (!d.channel || d.channel === 'YouTube Creator') d.channel = ytMeta.channel;
          d.category = classifyTopicLocally(`${d.title} ${d.channel} ${contextNote}`, d.mediaType);
        }
      }
    }));

    appState.extractedDrafts = normalizedDrafts;
    renderExtractedDrafts();
    showToast(
      usedOfflineFallback
        ? `Extracted ${normalizedDrafts.length} item${normalizedDrafts.length > 1 ? 's' : ''} using Smart Offline Parser!`
        : `Extracted ${normalizedDrafts.length} item${normalizedDrafts.length > 1 ? 's' : ''} with Gemini AI!`,
      'success'
    );
  } catch (err) {
    clearTimeout(stepTimer);
    console.error('Extraction error:', err);
    if (!getEffectiveGeminiApiKey()) {
      showToast('Add your Gemini API Key to analyze video/photo files, or use Caption/Text mode offline.', 'warning');
      hooks.onOpenApiKeyModal();
    } else {
      showToast('AI extraction encountered an issue. Verify your API key or try again.', 'error');
    }
  } finally {
    loadingEl.classList.add('hidden');
    submitBtn.disabled = false;
    submitBtn.classList.remove('opacity-60', 'cursor-not-allowed');
  }
}

export function renderExtractedDrafts() {
  const tray = document.getElementById('extraction-results-tray');
  const grid = document.getElementById('extracted-items-grid');
  const countLabel = document.getElementById('extracted-count-label');
  if (!tray || !grid || !countLabel) return;

  if (appState.extractedDrafts.length === 0) {
    tray.classList.add('hidden');
    return;
  }

  tray.classList.remove('hidden');
  countLabel.textContent = `Extracted ${appState.extractedDrafts.length} Item${appState.extractedDrafts.length > 1 ? 's' : ''}`;

  const allCats = getAllCategoryNames();
  const typeColors = {
    video: 'bg-[#FF0033]/20 text-rose-300 border-rose-500/40',
    book: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    podcast: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    remedy: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    exercise: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
  };

  grid.innerHTML = appState.extractedDrafts.map((draft, idx) => {
    const catOptions = [...new Set([...allCats, draft.category])]
      .map(c => `<option value="${escapeHtml(c)}" ${c === draft.category ? 'selected' : ''}>${escapeHtml(c)}</option>`)
      .join('');

    let extraBadge = '';
    if (draft.mediaType === 'remedy') {
      const ingCount = draft.ingredients?.length || 0;
      extraBadge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-500/30">${draft.remedyTarget === 'face' ? 'Face/Skin' : 'Hair'} • ${ingCount} ingr.</span>`;
    } else if (draft.mediaType === 'exercise') {
      extraBadge = `<span class="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">${draft.sets}× ${escapeHtml(draft.repsOrDuration)}</span>`;
    }

    const previewUrl = draft.mediaType === 'book'
      ? buildBookLinks(draft).openLibrary
      : safeExternalUrl(draft.youtubeUrl || draft.sourceUrl);

    return `
      <div class="rounded-xl bg-[#161A26] border border-[#23293A] p-3.5 flex gap-3">
        ${draft.mediaType === 'book' && draft.coverUrl ? `
          <img src="${safeExternalUrl(draft.coverUrl)}" alt="" class="w-12 h-16 rounded object-cover shrink-0 border border-[#23293A]" />
        ` : (draft.youtubeId ? `
          <img src="https://i.ytimg.com/vi/${escapeHtml(draft.youtubeId)}/hqdefault.jpg" alt="" class="w-24 aspect-video rounded-lg object-cover shrink-0 border border-[#23293A] bg-black self-start" />
        ` : '')}
        <div class="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
          <div class="space-y-1.5">
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                <select data-action="draft-type" data-index="${idx}" class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border outline-none cursor-pointer ${typeColors[draft.mediaType] || typeColors.video}">
                  <option value="video" ${draft.mediaType === 'video' ? 'selected' : ''}>Video</option>
                  <option value="book" ${draft.mediaType === 'book' ? 'selected' : ''}>Book</option>
                  <option value="podcast" ${draft.mediaType === 'podcast' ? 'selected' : ''}>Podcast</option>
                  <option value="remedy" ${draft.mediaType === 'remedy' ? 'selected' : ''}>DIY Remedy</option>
                  <option value="exercise" ${draft.mediaType === 'exercise' ? 'selected' : ''}>Exercise</option>
                </select>
                ${extraBadge}
                <span class="text-[11px] font-medium text-indigo-300 truncate">${escapeHtml(draft.channel)}</span>
              </div>
              <button type="button" data-action="draft-remove" data-index="${idx}" class="text-slate-500 hover:text-rose-400 transition p-0.5 shrink-0" title="Remove item">
                <i data-lucide="x" class="w-4 h-4"></i>
              </button>
            </div>
            <h4 class="text-sm font-semibold text-white leading-snug">${escapeHtml(draft.title)}</h4>
            <p class="text-xs text-slate-400 line-clamp-2">${escapeHtml(draft.summary)}</p>
          </div>

          <div class="flex items-center justify-between gap-2 pt-2 border-t border-[#23293A]/70">
            <select data-action="draft-category" data-index="${idx}" class="rounded-lg bg-[#090B10] border border-[#23293A] text-xs text-slate-200 px-2.5 py-1.5 outline-none focus:border-indigo-500">
              ${catOptions}
            </select>
            ${draft.mediaType !== 'remedy' ? `
              <a href="${previewUrl}" target="_blank" rel="noopener noreferrer" class="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1">
                <span>${draft.mediaType === 'book' ? 'Open Library' : (draft.youtubeId ? 'Open on YT' : 'Search YT')}</span>
                <i data-lucide="external-link" class="w-3 h-3"></i>
              </a>
            ` : `<span class="text-[11px] text-teal-400 font-medium">${escapeHtml(draft.frequency || 'DIY Recipe')}</span>`}
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) window.lucide.createIcons();
}

export async function updateDraftMediaType(index, newType) {
  const draft = appState.extractedDrafts[index];
  if (!draft) return;
  const updated = normalizeItem({ ...draft, mediaType: newType }, newType);
  updated.tempId = draft.tempId;
  if (newType === 'remedy' && !['Hair Remedies', 'Face & Skin'].includes(updated.category)) {
    updated.category = classifyTopicLocally(`${updated.title} ${updated.summary}`, 'remedy');
  } else if (newType === 'exercise' && !['Gym Fitness', 'Hair & Scalp Exercises'].includes(updated.category)) {
    updated.category = classifyTopicLocally(`${updated.title} ${updated.summary}`, 'exercise');
  } else if (newType === 'book' && !updated.olChecked) {
    const meta = await lookupOpenLibraryBook(updated.title, updated.channel);
    Object.assign(updated, meta);
  }
  appState.extractedDrafts[index] = updated;
  renderExtractedDrafts();
}

export function updateDraftCategory(index, newCat) {
  if (appState.extractedDrafts[index]) {
    appState.extractedDrafts[index].category = newCat;
  }
}

export function removeDraft(index) {
  appState.extractedDrafts.splice(index, 1);
  renderExtractedDrafts();
}

export function discardExtracted() {
  appState.extractedDrafts = [];
  renderExtractedDrafts();
}

export async function saveAllExtracted() {
  if (appState.extractedDrafts.length === 0) return;

  const draftsToSave = [...appState.extractedDrafts];
  appState.extractedDrafts = [];
  renderExtractedDrafts();

  const existingCats = getAllCategoryNames().map(c => c.toLowerCase());
  for (const draft of draftsToSave) {
    if (draft.category && !existingCats.includes(draft.category.toLowerCase())) {
      existingCats.push(draft.category.toLowerCase());
      await persistCategory(draft.category, draft.pillar || 'growth');
    }
  }

  for (let i = 0; i < draftsToSave.length; i++) {
    const { tempId, ...itemData } = draftsToSave[i];
    itemData.createdAt = Date.now() + i;
    await persistItem(itemData);
  }

  const linkInput = document.getElementById('reel-link-input');
  const linkPreview = document.getElementById('link-live-preview');
  if (linkInput) linkInput.value = '';
  if (linkPreview) {
    linkPreview.classList.add('hidden');
    linkPreview.innerHTML = '';
  }

  const firstType = draftsToSave[0]?.mediaType;
  if (firstType && appState.activeMediaTab !== 'all' && appState.activeMediaTab !== firstType) {
    hooks.onSelectMediaTab(firstType);
  }
  showToast(`Saved ${draftsToSave.length} item${draftsToSave.length > 1 ? 's' : ''} to your Vault!`, 'success');
}
