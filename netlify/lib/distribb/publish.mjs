// What happens when Distribb sends articles. Every article lands on one rolling
// branch, `distribb/articles`, with one pull request into main. Nothing goes
// live until that pull request is merged (or DISTRIBB_AUTO_MERGE is on), the
// same review step as every other change to animoplatform.net.
//
// One rolling pull request, rather than one per article, because every article
// also edits insights/index.html, sitemap.xml and llms.txt: separate pull
// requests would conflict with each other as soon as one was merged.

import { extractChrome, renderPost, isoDay } from './render.mjs';
import {
  RECORD_PATH, cleanSlug, readRecord, writeRecord, findStoredPost,
  upsertInsightsLink, upsertSitemap, upsertLlms,
} from './site-files.mjs';

export const TEST_ARTICLE_ID = 'connection-test';
export const PULL_TITLE = 'Distribb articles waiting for review';
const RESERVED_SLUGS = new Set(['index', 'assets', 'netlify', 'api']);

const respond = (status, body) => ({ status, body });

function checkArticle(article) {
  if (!article || typeof article !== 'object') return 'an article is not an object';
  if (article.id === undefined || article.id === null || String(article.id).trim() === '') return 'an article has no id';
  if (!String(article.title || '').trim()) return `article ${article.id} has no title`;
  if (!String(article.content_html || '').trim()) return `article ${article.id} has no content_html`;
  return null;
}

function commitMessage(results, key) {
  const verb = (r) => (r.isNew ? 'Add' : 'Update');
  const head = results.length === 1
    ? `${verb(results[0])} Distribb article: ${results[0].title}`
    : `Add or update ${results.length} Distribb articles`;
  const list = results.length > 1 ? `\n\n${results.map((r) => `- ${verb(r)}: ${r.title} (/insights/${r.slug}/)`).join('\n')}` : '';
  const trailers = [...results.map((r) => `Distribb-Article-Id: ${r.id}`), ...(key ? [`Distribb-Idempotency-Key: ${key}`] : [])];
  return `${head}${list}\n\n${trailers.join('\n')}\n`;
}

// Articles on the branch that are new or changed compared with main.
function pendingArticles(record, mainRecord) {
  return Object.entries(record.articles)
    .filter(([id, entry]) => JSON.stringify(mainRecord.articles[id]) !== JSON.stringify(entry))
    .map(([id, entry]) => ({ id, ...entry, isNew: !mainRecord.articles[id] }));
}

function pullBody(pending, conflict) {
  const rows = pending.map((p) => {
    const kind = p.isNew ? 'New post' : 'Update';
    const draft = p.status === 'Draft' ? ' · Draft: not indexed and not listed on /insights/' : '';
    return `- **${p.title}**: \`/insights/${p.slug}/\` (${kind}${draft})`;
  });
  return [
    'Distribb sent these articles for animoplatform.net. **Merging this pull request publishes them.**',
    '',
    ...rows,
    '',
    'Each new post also gets a link at the top of "More guides" on /insights/, an entry in sitemap.xml and a line in llms.txt.',
    'Check every page on the Netlify deploy preview before merging. To hold an article back, remove its folder and its lines from this branch, or close the pull request; Distribb keeps the article either way.',
    ...(conflict ? ['', '**Note:** this branch conflicts with main, so new articles were added without the latest main changes. Resolve the conflict before merging.'] : []),
    '',
    '_Written by the Distribb webhook (`netlify/functions/distribb-webhook.mjs`). New articles are added to this same pull request until it is merged._',
  ].join('\n');
}

export async function handleDelivery({ payload, gh, config, now = new Date(), idempotencyKey = '' }) {
  const eventType = payload?.event_type;
  const articles = payload?.data?.articles;
  if (eventType !== 'publish_articles' && eventType !== 'update_articles') {
    return respond(400, { ok: false, error: `Unknown event_type: ${eventType}` });
  }
  if (!Array.isArray(articles) || articles.length === 0) {
    return respond(400, { ok: false, error: 'The request has no articles in data.articles.' });
  }

  // Distribb's "Send Test Payload" button: answer, save nothing.
  const real = articles.filter((a) => String(a?.id) !== TEST_ARTICLE_ID);
  if (real.length === 0) {
    return respond(200, { ok: true, test: true, message: 'Connection test received by animoplatform.net. Nothing was saved.' });
  }
  for (const article of real) {
    const problem = checkArticle(article);
    if (problem) return respond(400, { ok: false, error: `Nothing was saved: ${problem}.` });
  }
  if (!gh) return respond(500, { ok: false, error: 'DISTRIBB_GITHUB_TOKEN is not set on the site, so the article cannot be saved.' });

  const { baseBranch, branch, siteUrl } = config;
  const key = String(idempotencyKey || '').trim().slice(0, 200);

  const mainSha = await gh.getBranchSha(baseBranch);
  if (!mainSha) throw new Error(`Branch ${baseBranch} was not found.`);
  const branchSha = await gh.getBranchSha(branch);
  let pull = branchSha ? await gh.findOpenPull(branch) : null;

  // Build on the open pull request's branch, brought up to date with main.
  // With no open pull request, start again from main.
  let baseSha = mainSha;
  let conflict = false;
  if (branchSha && pull) {
    const merged = await gh.mergeInto(branch, baseBranch, `Bring ${branch} up to date with ${baseBranch}`);
    if (merged === null) { conflict = true; baseSha = branchSha; }
    else baseSha = merged === 'up-to-date' ? branchSha : merged;
  }

  const [baseTree, recordText, indexHtml, sitemap, llms, insightDirs, mainRecordText] = await Promise.all([
    gh.getCommitTreeSha(baseSha),
    gh.getFile(RECORD_PATH, baseSha),
    gh.getFile('insights/index.html', baseSha),
    gh.getFile('sitemap.xml', baseSha),
    gh.getFile('llms.txt', baseSha),
    gh.listDirs('insights', baseSha),
    baseSha === mainSha ? Promise.resolve(undefined) : gh.getFile(RECORD_PATH, mainSha),
  ]);
  if (!indexHtml || !sitemap || !llms) throw new Error('Could not read insights/index.html, sitemap.xml or llms.txt from the repository.');

  const record = readRecord(recordText);
  const mainRecord = readRecord(mainRecordText === undefined ? recordText : mainRecordText);

  // A retry of a delivery that was already handled: answer the same way, change nothing.
  if (key && record.deliveries[key]) {
    const done = record.deliveries[key];
    return respond(200, {
      ok: true, duplicate: true, url: done.urls[0], urls: done.urls, external_id: done.slugs[0],
      ...(pull ? { pull_request: pull.html_url } : {}),
    });
  }

  // Updates must find their post, or the whole request changes nothing.
  const isUpdateEvent = eventType === 'update_articles';
  const plans = [];
  for (const article of real) {
    const stored = findStoredPost(record, article);
    if ((isUpdateEvent || article.update_only === true) && !stored) {
      return respond(404, { ok: false, error: `No post on animoplatform.net for Distribb article ${article.id}. Nothing was changed.` });
    }
    plans.push({ article, stored });
  }

  const chrome = extractChrome(indexHtml);
  const today = isoDay(now);
  const taken = new Set(insightDirs);
  const files = new Map();
  const results = [];
  let index = indexHtml;
  let map = sitemap;
  let llmsText = llms;

  for (const { article, stored } of plans) {
    const id = String(article.id);
    // An existing post keeps its URL. A new one gets a free folder under /insights/.
    if (stored && stored.id !== id) delete record.articles[stored.id];
    let slug = stored?.slug;
    if (!slug) {
      const wanted = cleanSlug(article.slug) || cleanSlug(article.title) || `post-${cleanSlug(id)}`;
      slug = wanted;
      for (let n = 2; taken.has(slug) || RESERVED_SLUGS.has(slug); n += 1) slug = `${wanted}-${n}`;
    }
    taken.add(slug);

    const datePublished = isoDay(article.published_at) || stored?.published || today;
    let dateModified = isoDay(article.updated_at) || today;
    if (dateModified < datePublished) dateModified = datePublished;
    const draft = String(article.status || '').trim().toLowerCase() === 'draft';
    const title = String(article.title).trim();
    const url = `${siteUrl}/insights/${slug}/`;

    files.set(`insights/${slug}/index.html`, renderPost({
      article: { ...article, id }, slug, chrome, siteUrl, datePublished, dateModified, draft,
    }));
    if (!draft) {
      index = upsertInsightsLink(index, { slug, title });
      map = upsertSitemap(map, { url, lastmod: dateModified, insightsUrl: `${siteUrl}/insights/` });
      llmsText = upsertLlms(llmsText, { url, title });
    }
    record.articles[id] = { slug, title, status: draft ? 'Draft' : 'Published', published: datePublished, modified: dateModified };
    results.push({ id, slug, url, title, draft, isNew: !stored });
  }

  if (key) record.deliveries[key] = { at: now.toISOString(), urls: results.map((r) => r.url), slugs: results.map((r) => r.slug) };
  const shared = {
    [RECORD_PATH]: [recordText, writeRecord(record)],
    'insights/index.html': [indexHtml, index],
    'sitemap.xml': [sitemap, map],
    'llms.txt': [llms, llmsText],
  };
  for (const [path, [before, after]] of Object.entries(shared)) if (before !== after) files.set(path, after);

  const entries = [...files].map(([path, content]) => ({ path, mode: '100644', type: 'blob', content }));
  const newTree = await gh.createTree(baseTree, entries);
  const changed = newTree !== baseTree;

  if (changed) {
    const commit = await gh.createCommit(commitMessage(results, key), newTree, [baseSha]);
    if (!branchSha) await gh.createBranch(branch, commit);
    else await gh.moveBranch(branch, commit, !pull); // starting over from main replaces the old branch
  }

  if (changed || pull) {
    const body = pullBody(pendingArticles(record, mainRecord), conflict);
    if (!pull) pull = await gh.createPull({ title: PULL_TITLE, head: branch, base: baseBranch, body });
    else if (changed) pull = (await gh.updatePull(pull.number, { body })) || pull;
  }

  let published = !changed && !pull; // identical to what is already live
  if (config.autoMerge && pull && !conflict && results.every((r) => !r.draft)) {
    published = await gh.mergePull(pull.number);
  }

  return respond(200, {
    ok: true,
    url: results[0].url,
    urls: results.map((r) => r.url),
    external_id: results[0].slug,
    status: published ? 'published' : 'waiting_for_review',
    ...(pull && !published ? { pull_request: pull.html_url } : {}),
    ...(conflict ? { note: 'The review branch conflicts with main; resolve it before merging.' } : {}),
  });
}
