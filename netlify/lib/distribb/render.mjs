// Turns a Distribb article into a static Insights page that matches the rest of
// animoplatform.net. The header, footer and asset versions are copied from the
// current insights/index.html, so a post always carries the live site chrome.

export const ARTICLE_CSS = '/assets/article-content.css?v=20261217-callouts';
const DEFAULT_IMAGE = 'https://animoplatform.net/assets/hero/animo-growth-system.jpg';
const JONATHAN_ID = 'https://animoplatform.net/about/#jonathan-nichols';
const TIME_ZONE = 'America/New_York';

export const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

// JSON for a <script type="application/ld+json"> block that cannot close the tag early.
const jsonForScript = (value) => JSON.stringify(value, null, 2).replace(/</g, '\\u003c');

function pick(html, pattern, what) {
  const match = html.match(pattern);
  if (!match) throw new Error(`Could not find ${what} in insights/index.html.`);
  return match[0];
}

function between(html, startMarker, endMarker, what) {
  const start = html.indexOf(startMarker);
  const end = start === -1 ? -1 : html.indexOf(endMarker, start);
  if (start === -1 || end === -1) throw new Error(`Could not find ${what} in insights/index.html.`);
  return html.slice(start, end).trim();
}

export function extractChrome(indexHtml) {
  const siteJs = pick(indexHtml, /<script type="module" src="\/assets\/site\.js\?v=[^"]*"><\/script>/, 'the site.js tag');
  const noCurrent = (html) => html.replace(/\saria-current="page"/g, '');
  return {
    analytics: pick(indexHtml, /<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=[^"]+"><\/script>\s*<script>window\.dataLayer[\s\S]*?<\/script>/, 'the Google Analytics tags'),
    pixel: pick(indexHtml, /<script src="\/assets\/meta-pixel\.js\?v=[^"]*"><\/script>/, 'the Meta Pixel tag'),
    headAssets: pick(indexHtml, /<link rel="icon"[\s\S]*?<link rel="stylesheet" href="\/assets\/site\.css\?v=[^"]*">/, 'the icon, font and site.css tags'),
    header: noCurrent(between(indexHtml, '<a class="skip-link"', '<nav class="breadcrumb"', 'the site header')),
    footer: noCurrent(between(indexHtml, '<footer class="site-footer"', siteJs, 'the site footer')),
    siteJs,
  };
}

const attrValue = (attrs, name) => {
  const m = attrs.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : '';
};

const isYouTubeEmbed = (src) => /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\/[\w-]+/i.test(src);

// Cleans Distribb's HTML before it goes on the site. Distribb is an
// authenticated source and every post is reviewed in a pull request, so this
// is a safety net: no scripts, styles, forms or event handlers, and only
// YouTube embeds. JSON-LD blocks (FAQ schema) are moved to the page head.
export function sanitizeBody(input) {
  let html = String(input || '');
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  if (bodyMatch) html = bodyMatch[1];
  html = html.replace(/<head\b[\s\S]*?<\/head\s*>/gi, '').replace(/<!doctype[^>]*>|<\/?(html|body)\b[^>]*>/gi, '');

  const jsonLd = [];
  html = html.replace(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi, (_, json) => {
    try { jsonLd.push(JSON.parse(json.trim())); } catch { /* drop invalid JSON-LD */ }
    return '';
  });

  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|template|object|embed|form|textarea|select|button|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|link|meta|base|object|embed|input|form|frame|frameset|applet)\b[^>]*>/gi, '');

  html = html.replace(/<iframe\b([^>]*)>(?:[\s\S]*?<\/iframe\s*>)?/gi, (_, attrs) => {
    const src = attrValue(attrs, 'src');
    if (!isYouTubeEmbed(src)) return '';
    const title = attrValue(attrs, 'title') || 'Video';
    return `<div class="article-embed"><iframe src="${escapeHtml(src)}" title="${escapeHtml(title)}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  });

  html = html
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+style\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(javascript|vbscript):[^"']*\2/gi, ' $1="#"')
    .replace(/\shref\s*=\s*(["'])\s*data:[^"']*\1/gi, ' href="#"');

  html = html
    .replace(/<h1(\s[^>]*)?>/gi, '<h2$1>').replace(/<\/h1\s*>/gi, '</h2>')
    .replace(/<img\b(?![^>]*\sloading=)/gi, '<img loading="lazy" decoding="async"')
    .replace(/<table\b/gi, '<div class="article-table"><table').replace(/<\/table\s*>/gi, '</table></div>')
    .replace(/<a\b(?=[^>]*\starget\s*=\s*["']?_blank)(?![^>]*\srel=)/gi, '<a rel="noopener"');

  return { html: html.trim(), jsonLd };
}

export function textWordCount(html) {
  const text = String(html).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  return text.split(/\s+/).filter(Boolean).length;
}

// "2026-12-16" in Louisville time.
export function isoDay(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

const displayDay = (day) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${day}T12:00:00Z`));

const shorten = (text, max) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 15)).replace(/[\s,.;:–-]+$/, '')}…`;
};

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const httpsUrl = (value) => (/^https:\/\/[^\s"'<>]+$/i.test(String(value || '').trim()) ? String(value).trim() : '');

export function renderPost({ article, slug, chrome, siteUrl, datePublished, dateModified, draft }) {
  const url = `${siteUrl}/insights/${slug}/`;
  const title = String(article.title || '').trim();
  const description = String(article.meta_description || '').trim();
  const author = String(article.author || '').trim() || 'Jonathan Nichols';
  const image = httpsUrl(article.image_url);
  const altText = String(article.alt_text || '').trim() || title;
  const tags = Array.isArray(article.tags) ? article.tags.map((t) => String(t).trim()).filter(Boolean) : [];

  const { html: body, jsonLd: extraJsonLd } = sanitizeBody(article.content_html);
  const minutes = Math.max(1, Math.round(textWordCount(body) / 230));
  const figure = image && !body.includes(image)
    ? `<figure class="article-figure"><img src="${escapeHtml(image)}" alt="${escapeHtml(altText)}" fetchpriority="high" decoding="async"></figure>\n`
    : '';

  const authorNode = author === 'Jonathan Nichols'
    ? { '@type': 'Person', '@id': JONATHAN_ID, name: author }
    : { '@type': 'Person', name: author };
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': `${url}#article`,
        headline: title,
        ...(description ? { description } : {}),
        ...(image ? { image } : {}),
        datePublished,
        dateModified,
        author: authorNode,
        publisher: { '@id': 'https://animoplatform.net/#organization' },
        isPartOf: { '@id': 'https://animoplatform.net/#website' },
        mainEntityOfPage: url,
        ...(tags.length ? { keywords: tags.join(', ') } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://animoplatform.net/' },
          { '@type': 'ListItem', position: 2, name: 'Insights', item: 'https://animoplatform.net/insights/' },
          { '@type': 'ListItem', position: 3, name: title, item: url },
        ],
      },
    ],
  };
  const extraBlocks = extraJsonLd.map((block) => `\n  <script type="application/ld+json">\n${jsonForScript(block)}\n  </script>`).join('');
  const eyebrow = tags.length ? `Guide · ${capitalize(tags[0])}` : 'Guide';
  const pageTitle = `${title} | Ánimo`;
  const ogImage = image || DEFAULT_IMAGE;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${chrome.analytics}
  ${chrome.pixel}
  <title>${escapeHtml(pageTitle)}</title>
  ${description ? `<meta name="description" content="${escapeHtml(description)}">\n  ` : ''}${draft ? '<meta name="robots" content="noindex">\n  ' : ''}<meta name="distribb-article-id" content="${escapeHtml(article.id)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="article"><meta property="og:url" content="${url}"><meta property="og:site_name" content="Ánimo">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">${description ? `<meta property="og:description" content="${escapeHtml(description)}">` : ''}<meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:card" content="summary_large_image">
  ${chrome.headAssets}
  <script type="application/ld+json">
${jsonForScript(graph)}
  </script>${extraBlocks}
  <link rel="stylesheet" href="${ARTICLE_CSS}">
</head>
<body>
  ${chrome.header}
  <nav class="breadcrumb" aria-label="Breadcrumb"><div class="container"><ol><li><a href="/">Home</a></li><li><i class="ph ph-caret-right" aria-hidden="true"></i></li><li><a href="/insights/">Insights</a></li><li><i class="ph ph-caret-right" aria-hidden="true"></i></li><li aria-current="page">${escapeHtml(shorten(title, 60))}</li></ol></div></nav>
  <main id="main">
    <article>
      <header class="page-hero article-hero"><div class="container">
<p class="eyebrow">${escapeHtml(eyebrow)}</p>
<h1 class="page-title page-title--long">${escapeHtml(title)}</h1>
${description ? `<p class="section-lede">${escapeHtml(description)}</p>\n` : ''}<div class="article-meta"><span>${escapeHtml(author)}</span><span><time datetime="${datePublished}">${displayDay(datePublished)}</time></span><span>${minutes}-minute read</span></div>
</div></header>

      <section class="section section--paper"><div class="container article-layout">
<div class="article-body">
${figure}${body}
</div>
<aside class="article-aside" aria-label="Free check">
<p class="guide-card__tag">Free, before any plan</p>
<strong>AI Search Visibility Check</strong>
<p>A written report on how your site shows up in Google, ChatGPT and other AI answers, by email within 2 business days.</p>
<a class="button button--dark" href="/contact/#check" data-track="distribb_post_aside_check">Get the free check <i class="ph ph-arrow-right" aria-hidden="true"></i></a>
</aside>
</div></section>
    </article>

    <section class="section"><div class="container"><div class="cta-block" data-reveal>
<div><p class="eyebrow">Start free</p><h2>Get the written check first. The call is optional.</h2><p>A written AI Search Visibility Check of your website, by email within 2 business days: how you show up in Google, ChatGPT and other AI answers, and what fixing the gaps could return. A 30-minute call with Jonathan is optional.</p></div>
<a class="button button--dark" href="/contact/#check" data-track="distribb_post_final_check">Get the free check <i class="ph ph-arrow-right" aria-hidden="true"></i></a>
</div></div></section>
  </main>

  ${chrome.footer}
  ${chrome.siteJs}
</body>
</html>
`;
}
