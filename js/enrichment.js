// ============================================================================
// External Metadata Enrichment (Open Library Books & YouTube oEmbed Videos)
// ============================================================================
import { appState } from './state.js';
import { extractYouTubeId } from './utils.js';

export async function lookupYouTubeVideo(urlOrId) {
  const youtubeId = extractYouTubeId(urlOrId);
  if (!youtubeId) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
  const thumbnailUrl = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

  const endpoints = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint);
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.title && !data?.error) {
        return {
          youtubeId,
          youtubeUrl: watchUrl,
          title: String(data.title).trim(),
          channel: String(data.author_name || 'YouTube Creator').trim(),
          thumbnailUrl: data.thumbnail_url || thumbnailUrl,
          resolved: true
        };
      }
    } catch (_) {
      // Try next fallback endpoint
    }
  }

  return {
    youtubeId,
    youtubeUrl: watchUrl,
    title: '',
    channel: '',
    thumbnailUrl,
    resolved: false
  };
}

export async function lookupOpenLibraryBook(title, author = '', isbn = '') {
  try {
    let url = '';
    if (isbn) {
      url = `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn.replace(/[^0-9Xx]/g, ''))}&limit=1`;
    } else {
      const params = new URLSearchParams({ title: title || '', limit: '1' });
      if (author && author !== 'Unknown Author') params.set('author', author);
      url = `https://openlibrary.org/search.json?${params.toString()}`;
    }

    const res = await fetch(url);
    const data = res.ok ? await res.json() : null;
    let doc = data?.docs?.[0];

    if (!doc && !isbn && (title || author)) {
      const fallbackRes = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(`${title} ${author}`.trim())}&limit=1`
      );
      const fallbackData = fallbackRes.ok ? await fallbackRes.json() : null;
      doc = fallbackData?.docs?.[0];
    }

    if (!doc) return { olChecked: true };

    return {
      olChecked: true,
      coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null,
      openLibraryKey: doc.key || null,
      isbn: Array.isArray(doc.isbn) && doc.isbn.length > 0 ? doc.isbn[0] : (isbn || null),
      publishYear: doc.first_publish_year || null,
      pageCount: doc.number_of_pages_median || null,
      rating: typeof doc.ratings_average === 'number' ? Number(doc.ratings_average.toFixed(1)) : null,
      resolvedAuthor: Array.isArray(doc.author_name) && doc.author_name.length > 0 ? doc.author_name[0] : null
    };
  } catch (_) {
    return { olChecked: true };
  }
}

export async function enrichMissingBookCovers(onBookUpdated) {
  const toEnrich = appState.items.filter(it => it.mediaType === 'book' && !it.coverUrl && !it.olChecked);
  if (toEnrich.length === 0) return;

  for (let i = 0; i < toEnrich.length; i += 3) {
    const chunk = toEnrich.slice(i, i + 3);
    const results = await Promise.all(
      chunk.map(b => lookupOpenLibraryBook(b.title, b.channel, b.isbn))
    );
    let changed = false;
    for (let idx = 0; idx < chunk.length; idx++) {
      const book = chunk[idx];
      const meta = results[idx];
      if (!meta) continue;
      const target = appState.items.find(x => x.id === book.id);
      if (target) {
        target.olChecked = true;
        if (meta.coverUrl) target.coverUrl = meta.coverUrl;
        if (meta.openLibraryKey) target.openLibraryKey = meta.openLibraryKey;
        if (meta.isbn && !target.isbn) target.isbn = meta.isbn;
        if (meta.publishYear && !target.publishYear) target.publishYear = meta.publishYear;
        if (meta.pageCount && !target.pageCount) target.pageCount = meta.pageCount;
        if (meta.rating && !target.rating) target.rating = meta.rating;
        changed = true;
        if (onBookUpdated) {
          onBookUpdated(target);
        }
      }
    }
    if (changed && onBookUpdated) {
      onBookUpdated(null, true);
    }
  }
}
