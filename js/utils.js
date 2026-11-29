// ============================================================================
// Pure utility helpers (sanitization, URL parsing, dates, toasts, parsing)
// ============================================================================

export function escapeHtml(str) {
  if (str === null || str === undefined || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function safeExternalUrl(url) {
  if (!url) return '#';
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch (_) {}
  return '#';
}

export function extractYouTubeId(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /(?:(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#\s]*&)?v=|youtu\.be\/|(?:www\.)?youtube\.com\/(?:embed|shorts|live|v)\/)([a-zA-Z0-9_-]{11})/,
    /[?&]v=([a-zA-Z0-9_-]{11})/
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match && match[1]) return match[1];
  }
  return null;
}

export function buildBookLinks(item) {
  const q = encodeURIComponent(`${item.title || ''} ${item.channel || ''}`.trim());
  return {
    openLibrary: item.openLibraryKey
      ? `https://openlibrary.org${item.openLibraryKey}`
      : `https://openlibrary.org/search?q=${q}`,
    goodreads: `https://www.goodreads.com/search?q=${q}`,
    worldcat: `https://search.worldcat.org/search?q=${q}`,
    amazon: `https://www.amazon.com/s?k=${q}&i=stripbooks`
  };
}

export function buildPodcastLinks(item) {
  const q = encodeURIComponent(`${item.title || ''} ${item.channel || ''}`.trim());
  return {
    spotify: `https://open.spotify.com/search/${q}`,
    apple: `https://podcasts.apple.com/search?term=${q}`,
    youtube: item.youtubeUrl && item.youtubeUrl !== '#'
      ? safeExternalUrl(item.youtubeUrl)
      : `https://www.youtube.com/results?search_query=${q}`
  };
}

export function generateId(prefix = 'local') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isWithinDays(timestamp, days = 30) {
  if (!timestamp) return false;
  return Date.now() - Number(timestamp) <= days * 24 * 60 * 60 * 1000;
}

export function formatRelativeDate(timestamp) {
  if (!timestamp) return 'Never';
  const diffMs = Date.now() - Number(timestamp);
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(Number(timestamp)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const IRRITANT_PATTERNS = [
  { regex: /\blemon\b|\blime\b|\bcitrus\b/i, label: 'Citrus/Acid' },
  { regex: /\bessential oil\b|\btea tree\b|\bpeppermint\b|\brosemary.*oil\b/i, label: 'Dilute Essential Oil' },
  { regex: /\bbaking soda\b/i, label: 'High pH (Baking Soda)' },
  { regex: /\bapple cider vinegar\b|\bacv\b|\bvinegar\b/i, label: 'Dilute Acid (ACV)' },
  { regex: /\bcinnamon\b|\bclove\b|\bginger\b|\bonion\b/i, label: 'Potential Sensitizer' }
];

export function detectIrritants(item) {
  const haystack = [
    item.title || '',
    item.safetyNote || '',
    ...(Array.isArray(item.ingredients) ? item.ingredients.map(i => `${i.amount || ''} ${i.name || ''}`) : [])
  ].join(' ');
  const found = [];
  for (const rule of IRRITANT_PATTERNS) {
    if (rule.regex.test(haystack)) found.push(rule.label);
  }
  return found;
}

export function parseLinesList(text) {
  if (!text) return [];
  return String(text)
    .split(/\r?\n/)
    .map(l => l.replace(/^(?:\d+[\.\)\-:]|[\-\*\•])\s*/, '').trim())
    .filter(Boolean);
}

export function parseCommaList(text) {
  if (!text) return [];
  return String(text)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function parseIngredientsText(text) {
  const lines = parseLinesList(text);
  return lines.map(line => {
    if (line.includes('|')) {
      const [amount, ...rest] = line.split('|');
      return { amount: amount.trim(), name: rest.join('|').trim() || amount.trim() };
    }
    const qtyMatch = line.match(/^([\d¼½¾\/\-\.–]+\s*(?:tbsp|tsp|cup|cups|drops?|ml|g|oz|pinch|strip|leaves|petals|cloves?|slices?|parts?)?)\s+(.+)$/i);
    if (qtyMatch && /\d|pinch|strip|half/i.test(qtyMatch[1])) {
      return { amount: qtyMatch[1].trim(), name: qtyMatch[2].trim() };
    }
    return { amount: '', name: line };
  });
}

export function formatIngredientsText(ingredients) {
  if (!Array.isArray(ingredients) || ingredients.length === 0) return '';
  return ingredients
    .map(i => (i.amount ? `${i.amount} | ${i.name}` : i.name))
    .join('\n');
}

export function renderStarsHtml(rating = 0, itemId = '', interactive = false) {
  const val = Number(rating) || 0;
  let html = '<span class="inline-flex items-center gap-0.5">';
  for (let i = 1; i <= 5; i++) {
    const filled = i <= val;
    if (interactive && itemId) {
      html += `<button type="button" data-action="rate-item" data-id="${escapeHtml(itemId)}" data-rating="${i}" class="p-0.5 transition hover:scale-110 ${filled ? 'text-amber-400' : 'text-slate-600 hover:text-amber-300'}" title="Rate ${i} star${i > 1 ? 's' : ''}">★</button>`;
    } else {
      html += `<span class="${filled ? 'text-amber-400' : 'text-slate-700'}">★</span>`;
    }
  }
  html += '</span>';
  return html;
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');

  const styles = {
    success: 'bg-[#161A26] border-emerald-500/40 text-emerald-200',
    warning: 'bg-[#161A26] border-amber-500/40 text-amber-200',
    error: 'bg-[#161A26] border-rose-500/40 text-rose-200',
    info: 'bg-[#161A26] border-indigo-500/40 text-slate-200'
  };

  const icons = {
    success: 'check-circle-2',
    warning: 'alert-triangle',
    error: 'x-circle',
    info: 'info'
  };

  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium transition-all duration-300 ${styles[type] || styles.info}`;
  toast.innerHTML = `
    <i data-lucide="${icons[type] || 'info'}" class="w-4 h-4 shrink-0"></i>
    <span>${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);
  if (window.lucide) window.lucide.createIcons();

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}
