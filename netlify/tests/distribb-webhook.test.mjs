// Tests for the Distribb webhook. Run from the repo root: node --test netlify/tests/
// GitHub is replaced by an in-memory repository seeded with the real site files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GitHubError } from '../lib/distribb/github.mjs';
import { handleDelivery, PULL_TITLE } from '../lib/distribb/publish.mjs';
import { sanitizeBody, extractChrome } from '../lib/distribb/render.mjs';
import { cleanSlug, RECORD_PATH } from '../lib/distribb/site-files.mjs';
import distribbWebhook from '../functions/distribb-webhook.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path) => readFileSync(root + path, 'utf8');
const SITE = {
  'insights/index.html': read('insights/index.html'),
  // The Insights date only moves forward, and each merged article moves the live
  // one forward, so start it before NOW to keep these tests from depending on it.
  'sitemap.xml': read('sitemap.xml').replace(/(<loc>https:\/\/animoplatform\.net\/insights\/<\/loc><lastmod>)[^<]*/, '$12026-01-01'),
  'llms.txt': read('llms.txt'),
  'insights/seo-vs-google-ads/index.html': read('insights/seo-vs-google-ads/index.html'),
  'index.html': '<!DOCTYPE html><title>home</title>',
};
const CONFIG = { baseBranch: 'main', branch: 'distribb/articles', siteUrl: 'https://animoplatform.net', autoMerge: false };
const NOW = new Date('2026-12-16T15:00:00Z');

// ---- In-memory GitHub -------------------------------------------------------

class FakeGitHub {
  constructor(files) {
    this.owner = 'jmnich05';
    this.objects = new Map();
    this.refs = new Map([['main', this.commit(this.tree(new Map(Object.entries(files))), [], 'initial')]]);
    this.pulls = [];
    this.commits = 0;
  }

  hash(text) { return createHash('sha1').update(text).digest('hex'); }
  tree(files) {
    const sha = this.hash(`tree${JSON.stringify([...files].sort())}`);
    this.objects.set(sha, { files: new Map(files) });
    return sha;
  }
  commit(tree, parents, message) {
    const sha = this.hash(`commit${tree}${parents.join()}${message}${this.objects.size}`);
    this.objects.set(sha, { tree, parents, message });
    return sha;
  }
  filesAt(ref) {
    const sha = this.refs.get(ref) || ref;
    return this.objects.get(this.objects.get(sha).tree).files;
  }
  ancestors(sha) {
    const seen = new Set();
    const stack = [sha];
    while (stack.length) {
      const s = stack.pop();
      if (seen.has(s)) continue;
      seen.add(s);
      stack.push(...this.objects.get(s).parents);
    }
    return seen;
  }

  // Edit main directly, as if another pull request was merged.
  pushToMain(changes) {
    const files = new Map(this.filesAt('main'));
    for (const [path, content] of Object.entries(changes)) files.set(path, content);
    this.refs.set('main', this.commit(this.tree(files), [this.refs.get('main')], 'other change'));
  }

  async getBranchSha(branch) { return this.refs.get(branch) || null; }
  async getCommitTreeSha(sha) { return this.objects.get(sha).tree; }
  async getFile(path, ref) { return this.filesAt(ref).get(path) ?? null; }
  async listDirs(path, ref) {
    const dirs = new Set();
    for (const file of this.filesAt(ref).keys()) {
      if (file.startsWith(`${path}/`)) {
        const rest = file.slice(path.length + 1).split('/');
        if (rest.length > 1) dirs.add(rest[0]);
      }
    }
    return [...dirs];
  }
  async createTree(base, entries) {
    const files = new Map(this.objects.get(base).files);
    for (const e of entries) files.set(e.path, e.content);
    return this.tree(files);
  }
  async createCommit(message, tree, parents) { this.commits += 1; return this.commit(tree, parents, message); }
  async createBranch(branch, sha) {
    if (this.refs.has(branch)) throw new GitHubError('Reference already exists', 422);
    this.refs.set(branch, sha);
  }
  async moveBranch(branch, sha, force) {
    if (!force && !this.ancestors(sha).has(this.refs.get(branch))) throw new GitHubError('Update is not a fast forward', 422);
    this.refs.set(branch, sha);
  }
  async mergeInto(base, head) {
    const baseSha = this.refs.get(base);
    const headSha = this.refs.get(head);
    if (this.ancestors(baseSha).has(headSha)) return 'up-to-date';
    const headAncestors = this.ancestors(headSha);
    const common = [...this.ancestors(baseSha)].find((s) => headAncestors.has(s) && this.objects.get(s).tree);
    const was = this.objects.get(this.objects.get(common).tree).files;
    const ours = this.filesAt(baseSha);
    const theirs = this.filesAt(headSha);
    const merged = new Map(ours);
    for (const path of new Set([...theirs.keys(), ...was.keys()])) {
      if (theirs.get(path) === was.get(path)) continue;
      if (ours.get(path) !== was.get(path) && ours.get(path) !== theirs.get(path)) return null; // conflict
      merged.set(path, theirs.get(path));
    }
    const sha = this.commit(this.tree(merged), [baseSha, headSha], 'merge main');
    this.refs.set(base, sha);
    return sha;
  }
  async findOpenPull(branch) { return this.pulls.find((p) => p.head === branch && p.state === 'open') || null; }
  async createPull({ title, head, base, body }) {
    const pull = { number: 100 + this.pulls.length, html_url: `https://github.com/x/pull/${100 + this.pulls.length}`, title, head, base, body, state: 'open' };
    this.pulls.push(pull);
    return pull;
  }
  async updatePull(number, fields) {
    const pull = this.pulls.find((p) => p.number === number);
    Object.assign(pull, fields);
    return pull;
  }
  async mergePull(number) {
    const pull = this.pulls.find((p) => p.number === number);
    const head = this.refs.get(pull.head);
    this.refs.set('main', this.commit(this.objects.get(head).tree, [this.refs.get('main'), head], 'merge pull'));
    pull.state = 'merged';
    return true;
  }
}

// ---- Helpers ----------------------------------------------------------------

const article = (overrides = {}) => ({
  id: '501',
  title: 'How Louisville Small Businesses Show Up in ChatGPT',
  slug: 'louisville-small-business-chatgpt',
  content_html: `<h1>Ignored heading</h1>
<p>Most owners never check what ChatGPT says about them.</p>
<h2>What to fix first</h2>
<p onclick="alert(1)">Start with <a href="javascript:alert(1)">this</a> and <a href="https://example.com" target="_blank">that</a>.</p>
<script>alert('x')</script>
<style>p{color:red}</style>
<iframe src="https://evil.example/x"></iframe>
<iframe src="https://www.youtube.com/embed/abc123" title="Demo"></iframe>
<table><thead><tr><th>Tool</th><th>Price</th></tr></thead><tbody><tr><td>A</td><td>$1</td></tr></tbody></table>
<img src="https://cdn.distribb.io/x.png" alt="chart" onerror="steal()">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[]}</script>`,
  content_markdown: '# ignored',
  meta_description: 'What ChatGPT says about your business, and how to change it.',
  published_at: '2026-12-16T14:00:00Z',
  updated_at: '2026-12-16T14:00:00Z',
  image_url: 'https://cdn.distribb.io/featured.jpg',
  alt_text: 'A shop owner checking ChatGPT',
  tags: ['ai search', 'local seo'],
  author: 'Jonathan Nichols',
  status: 'Published',
  is_update: false,
  update_only: false,
  ...overrides,
});

const deliver = (gh, articles, { event = 'publish_articles', key = '', config = CONFIG } = {}) => handleDelivery({
  payload: { event_type: event, timestamp: NOW.toISOString(), data: { articles } },
  gh, config, now: NOW, idempotencyKey: key,
});

// ---- The HTTP endpoint ----------------------------------------------------------

const TOKEN = 'a'.repeat(48);
const request = (headers, body, method = 'POST') => new Request('https://animoplatform.net/api/distribb-webhook', {
  method, headers: { 'Content-Type': 'application/json', ...headers }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
});
const testPayload = { event_type: 'publish_articles', data: { articles: [{ id: 'connection-test', title: 'Distribb connection test', slug: 'distribb-connection-test', status: 'Draft' }] } };

test('endpoint: rejects a missing or wrong token with 401', async () => {
  process.env.DISTRIBB_WEBHOOK_TOKEN = TOKEN;
  delete process.env.DISTRIBB_GITHUB_TOKEN;
  assert.equal((await distribbWebhook(request({}, testPayload))).status, 401);
  assert.equal((await distribbWebhook(request({ Authorization: 'Bearer wrong' }, testPayload))).status, 401);
  assert.equal((await distribbWebhook(request({ 'X-API-Key': `${TOKEN}x` }, testPayload))).status, 401);
});

test('endpoint: accepts the token in any of the three headers and answers the test payload without saving', async () => {
  process.env.DISTRIBB_WEBHOOK_TOKEN = TOKEN;
  delete process.env.DISTRIBB_GITHUB_TOKEN;
  for (const headers of [{ Authorization: `Bearer ${TOKEN}` }, { 'X-API-Key': TOKEN }, { 'x-make-apikey': TOKEN }, { Authorization: 'Bearer wrong', 'x-make-apikey': TOKEN }]) {
    const res = await distribbWebhook(request(headers, testPayload));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.test, true);
  }
});

test('endpoint: refuses GET, a short token setting, bad JSON, and real articles without a GitHub token', async () => {
  process.env.DISTRIBB_WEBHOOK_TOKEN = TOKEN;
  delete process.env.DISTRIBB_GITHUB_TOKEN;
  assert.equal((await distribbWebhook(request({ Authorization: `Bearer ${TOKEN}` }, null, 'GET'))).status, 405);
  const bad = new Request('https://animoplatform.net/api/distribb-webhook', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: '{not json' });
  assert.equal((await distribbWebhook(bad)).status, 400);
  const real = await distribbWebhook(request({ Authorization: `Bearer ${TOKEN}` }, { event_type: 'publish_articles', data: { articles: [article()] } }));
  assert.equal(real.status, 500);
  assert.match((await real.json()).error, /DISTRIBB_GITHUB_TOKEN/);
  process.env.DISTRIBB_WEBHOOK_TOKEN = 'short';
  assert.equal((await distribbWebhook(request({ Authorization: 'Bearer short' }, testPayload))).status, 500);
});

// ---- Publishing -------------------------------------------------------------------

test('a new article becomes a post on the review branch with one pull request', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [article()], { key: 'key-1' });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.url, 'https://animoplatform.net/insights/louisville-small-business-chatgpt/');
  assert.equal(res.body.external_id, 'louisville-small-business-chatgpt');
  assert.equal(res.body.status, 'waiting_for_review');
  assert.equal(gh.pulls.length, 1);
  assert.equal(gh.pulls[0].title, PULL_TITLE);
  assert.match(gh.pulls[0].body, /How Louisville Small Businesses Show Up in ChatGPT/);

  const files = gh.filesAt('distribb/articles');
  const page = files.get('insights/louisville-small-business-chatgpt/index.html');
  assert.ok(page.includes('<h1 class="page-title page-title--long">How Louisville Small Businesses Show Up in ChatGPT</h1>'));
  assert.ok(page.includes('<link rel="canonical" href="https://animoplatform.net/insights/louisville-small-business-chatgpt/">'));
  assert.ok(page.includes('<meta name="distribb-article-id" content="501">'));
  assert.ok(page.includes('<time datetime="2026-12-16">December 16, 2026</time>'));
  assert.ok(page.includes('"@type": "FAQPage"'), 'FAQ JSON-LD moved to the head');
  assert.ok(page.includes('"@id": "https://animoplatform.net/about/#jonathan-nichols"'));
  assert.ok(page.includes('youtube.com/embed/abc123'));
  assert.ok(page.includes('<div class="article-table"><table>'));
  assert.ok(page.includes('<figure class="article-figure"><img src="https://cdn.distribb.io/featured.jpg"'));
  assert.ok(page.includes('/assets/article-content.css?v='));
  assert.ok(page.includes('<a class="nav-free" href="/contact/#check"'), 'live header copied');
  assert.ok(page.includes('<footer class="site-footer">'), 'live footer copied');
  for (const bad of ['alert(', 'evil.example', 'steal()', '<style', 'onclick', 'Ignored heading</h1>', '# ignored', 'aria-current="page">Insights']) {
    assert.ok(!page.includes(bad), `page should not contain ${bad}`);
  }
  assert.ok(!page.includes('noindex'));

  assert.ok(files.get('insights/index.html').includes('<div class="seo-links seo-links--grid" data-reveal><a class="seo-link seo-link--light" href="/insights/louisville-small-business-chatgpt/"><span>How Louisville Small Businesses Show Up in ChatGPT</span>'));
  assert.ok(files.get('sitemap.xml').includes('<url><loc>https://animoplatform.net/insights/louisville-small-business-chatgpt/</loc><lastmod>2026-12-16</lastmod>'));
  assert.ok(files.get('sitemap.xml').includes('<loc>https://animoplatform.net/insights/</loc><lastmod>2026-12-16</lastmod>'));
  assert.ok(files.get('llms.txt').includes('- [Insights](https://animoplatform.net/insights/): all guides and posts\n- [How Louisville Small Businesses Show Up in ChatGPT](https://animoplatform.net/insights/louisville-small-business-chatgpt/)'));
  const record = JSON.parse(files.get(RECORD_PATH));
  assert.equal(record.articles['501'].slug, 'louisville-small-business-chatgpt');
  assert.deepEqual(record.deliveries['key-1'].slugs, ['louisville-small-business-chatgpt']);

  // main is untouched until the pull request is merged
  assert.equal(gh.filesAt('main').get('insights/index.html'), SITE['insights/index.html']);
});

test('a retry with the same Idempotency-Key changes nothing', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()], { key: 'key-1' });
  const before = gh.refs.get('distribb/articles');
  const commits = gh.commits;
  const res = await deliver(gh, [article()], { key: 'key-1' });
  assert.equal(res.status, 200);
  assert.equal(res.body.duplicate, true);
  assert.equal(res.body.url, 'https://animoplatform.net/insights/louisville-small-business-chatgpt/');
  assert.equal(gh.refs.get('distribb/articles'), before);
  assert.equal(gh.commits, commits);
});

test('the same article sent again without a key makes no new commit', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()]);
  const commits = gh.commits;
  const res = await deliver(gh, [article()]);
  assert.equal(res.status, 200);
  assert.equal(gh.commits, commits);
  assert.equal(gh.pulls.length, 1);
});

test('a second article joins the same open pull request', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()], { key: 'k1' });
  await deliver(gh, [article({ id: '502', title: 'Google Business Profile Basics', slug: 'google-business-profile-basics' })], { key: 'k2' });
  assert.equal(gh.pulls.length, 1);
  assert.match(gh.pulls[0].body, /How Louisville Small Businesses/);
  assert.match(gh.pulls[0].body, /Google Business Profile Basics/);
  const files = gh.filesAt('distribb/articles');
  assert.ok(files.has('insights/louisville-small-business-chatgpt/index.html'));
  assert.ok(files.has('insights/google-business-profile-basics/index.html'));
  const grid = files.get('insights/index.html');
  assert.ok(grid.indexOf('google-business-profile-basics') < grid.indexOf('louisville-small-business-chatgpt'), 'newest first');
});

test('after merging, an update keeps the URL and opens a new pull request', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()], { key: 'k1' });
  await gh.mergePull(gh.pulls[0].number);
  const res = await deliver(gh, [article({ title: 'How Louisville Businesses Show Up in ChatGPT (2027)', slug: 'a-new-slug-from-distribb', updated_at: '2026-12-20T10:00:00Z', is_update: true, update_only: true })], { event: 'update_articles', key: 'k2' });
  assert.equal(res.status, 200);
  assert.equal(res.body.url, 'https://animoplatform.net/insights/louisville-small-business-chatgpt/');
  assert.equal(gh.pulls.length, 2);
  assert.equal(gh.pulls[1].state, 'open');
  assert.match(gh.pulls[1].body, /\(Update\)/);
  const files = gh.filesAt('distribb/articles');
  assert.ok(!files.has('insights/a-new-slug-from-distribb/index.html'));
  const page = files.get('insights/louisville-small-business-chatgpt/index.html');
  assert.ok(page.includes('How Louisville Businesses Show Up in ChatGPT (2027)'));
  assert.ok(page.includes('"datePublished": "2026-12-16"'));
  assert.ok(page.includes('"dateModified": "2026-12-20"'));
  const grid = files.get('insights/index.html');
  assert.equal(grid.split('href="/insights/louisville-small-business-chatgpt/"').length, 2, 'listed once');
  assert.ok(grid.includes('<span>How Louisville Businesses Show Up in ChatGPT (2027)</span>'));
  assert.ok(files.get('sitemap.xml').includes('<loc>https://animoplatform.net/insights/louisville-small-business-chatgpt/</loc><lastmod>2026-12-20</lastmod>'));
});

test('an update can find its post by slug or URL when the id is unknown', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()]);
  await gh.mergePull(gh.pulls[0].number);
  const res = await deliver(gh, [article({ id: '999', url: 'https://animoplatform.net/insights/louisville-small-business-chatgpt/', update_only: true })], { event: 'update_articles' });
  assert.equal(res.status, 200);
  assert.equal(res.body.external_id, 'louisville-small-business-chatgpt');
  const record = JSON.parse(gh.filesAt('distribb/articles').get(RECORD_PATH));
  assert.deepEqual(Object.keys(record.articles), ['999']);
});

test('an update for an unknown article returns 404 and creates nothing', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [article({ id: '777', slug: 'never-seen', update_only: true })], { event: 'update_articles' });
  assert.equal(res.status, 404);
  assert.equal(res.body.ok, false);
  assert.equal(gh.refs.has('distribb/articles'), false);
  assert.equal(gh.commits, 0);
});

test('a draft gets noindex and is not listed', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [article({ status: 'Draft' })]);
  assert.equal(res.status, 200);
  const files = gh.filesAt('distribb/articles');
  assert.ok(files.get('insights/louisville-small-business-chatgpt/index.html').includes('<meta name="robots" content="noindex">'));
  assert.equal(files.get('insights/index.html'), SITE['insights/index.html']);
  assert.equal(files.get('sitemap.xml'), SITE['sitemap.xml']);
  assert.equal(files.get('llms.txt'), SITE['llms.txt']);
  assert.match(gh.pulls[0].body, /Draft: not indexed/);
});

test('a slug that clashes with an existing page gets a number', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [article({ slug: 'seo-vs-google-ads' })]);
  assert.equal(res.body.external_id, 'seo-vs-google-ads-2');
  const files = gh.filesAt('distribb/articles');
  assert.equal(files.get('insights/seo-vs-google-ads/index.html'), SITE['insights/seo-vs-google-ads/index.html']);
});

test('the review branch picks up changes made to main in the meantime', async () => {
  const gh = new FakeGitHub(SITE);
  await deliver(gh, [article()]);
  gh.pushToMain({ 'pricing/index.html': 'new pricing page' });
  await deliver(gh, [article({ id: '502', title: 'Second post', slug: 'second-post' })]);
  const files = gh.filesAt('distribb/articles');
  assert.equal(files.get('pricing/index.html'), 'new pricing page');
  assert.ok(files.has('insights/louisville-small-business-chatgpt/index.html'));
  assert.ok(files.has('insights/second-post/index.html'));
  assert.equal(gh.pulls.length, 1);
});

test('auto-merge publishes straight away when switched on', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [article()], { config: { ...CONFIG, autoMerge: true } });
  assert.equal(res.body.status, 'published');
  assert.ok(gh.filesAt('main').has('insights/louisville-small-business-chatgpt/index.html'));
  assert.equal(res.body.pull_request, undefined);
});

test('the test article is skipped even when sent with a real one', async () => {
  const gh = new FakeGitHub(SITE);
  const res = await deliver(gh, [{ id: 'connection-test', title: 'Distribb connection test', slug: 'distribb-connection-test', status: 'Draft' }, article()]);
  assert.equal(res.status, 200);
  assert.ok(!gh.filesAt('distribb/articles').has('insights/distribb-connection-test/index.html'));
});

test('bad requests are refused without touching GitHub', async () => {
  const gh = new FakeGitHub(SITE);
  assert.equal((await deliver(gh, [article({ title: '' })])).status, 400);
  assert.equal((await deliver(gh, [article({ content_html: '' })])).status, 400);
  assert.equal((await deliver(gh, [], {})).status, 400);
  assert.equal((await handleDelivery({ payload: { event_type: 'delete_articles', data: { articles: [article()] } }, gh, config: CONFIG })).status, 400);
  assert.equal(gh.commits, 0);
});

// ---- Pieces -----------------------------------------------------------------

test('sanitizeBody strips unsafe markup', () => {
  const { html, jsonLd } = sanitizeBody('<p style="color:red" onmouseover="x()">Hi</p><a href=" javascript:void(0)">x</a><a href="data:text/html,x">y</a><svg onload="x()"><script>1</script></svg><img src="a.png"><script type="application/ld+json">{bad json</script>');
  assert.equal(jsonLd.length, 0);
  assert.ok(!/style=|onmouseover|javascript:|data:text|<svg|<script/.test(html), html);
  assert.ok(html.includes('<img loading="lazy" decoding="async" src="a.png">'));
});

test('extractChrome reads the live header and footer', () => {
  const chrome = extractChrome(SITE['insights/index.html']);
  assert.match(chrome.headAssets, /site\.css\?v=/);
  assert.match(chrome.header, /^<a class="skip-link"/);
  assert.ok(!chrome.footer.includes('aria-current'));
  assert.match(chrome.siteJs, /site\.js\?v=/);
  assert.throws(() => extractChrome('<html></html>'), /Could not find/);
});

test('cleanSlug makes safe folder names', () => {
  assert.equal(cleanSlug('Ánimo’s Guide: SEO & AI (2027)!'), 'animo-s-guide-seo-ai-2027');
  assert.equal(cleanSlug('../../etc/passwd'), 'etc-passwd');
  assert.equal(cleanSlug(''), '');
});
