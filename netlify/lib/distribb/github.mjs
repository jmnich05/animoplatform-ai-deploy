// A small GitHub REST client for the Distribb webhook. It only touches the one
// repository it is given, using a fine-grained token with Contents and Pull
// requests read/write access.

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
  }
}

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export function createGitHub({ token, repo, fetchImpl = globalThis.fetch }) {
  if (!token) throw new GitHubError('DISTRIBB_GITHUB_TOKEN is not set on the site.', 500);
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new GitHubError(`Bad repository name: ${repo}`, 500);
  const owner = repo.split('/')[0];

  async function call(method, path, body, okStatuses = [200, 201]) {
    const res = await fetchImpl(`${API}/repos/${repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'animoplatform-distribb-webhook',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!okStatuses.includes(res.status)) {
      let detail = '';
      try { detail = (await res.json()).message || ''; } catch { /* not JSON */ }
      throw new GitHubError(`GitHub ${method} ${path.split('?')[0]} returned ${res.status}${detail ? `: ${detail}` : ''}`, res.status);
    }
    if (res.status === 204 || res.status === 404) return { status: res.status, data: null };
    return { status: res.status, data: await res.json() };
  }

  return {
    owner,

    async getBranchSha(branch) {
      const { data } = await call('GET', `/git/ref/heads/${encodePath(branch)}`, null, [200, 404]);
      return data ? data.object.sha : null;
    },

    async getCommitTreeSha(sha) {
      const { data } = await call('GET', `/git/commits/${sha}`);
      return data.tree.sha;
    },

    // Returns the file's text, or null when the file does not exist at that ref.
    async getFile(path, ref) {
      const { data } = await call('GET', `/contents/${encodePath(path)}?ref=${ref}`, null, [200, 404]);
      if (!data || Array.isArray(data) || data.type !== 'file') return null;
      if (data.encoding !== 'base64') throw new GitHubError(`${path} is too large to read through the API.`, 500);
      return Buffer.from(data.content, 'base64').toString('utf8');
    },

    // Names of the folders directly inside a directory, or [] when it is missing.
    async listDirs(path, ref) {
      const { data } = await call('GET', `/contents/${encodePath(path)}?ref=${ref}`, null, [200, 404]);
      return Array.isArray(data) ? data.filter((e) => e.type === 'dir').map((e) => e.name) : [];
    },

    async createTree(baseTree, entries) {
      const { data } = await call('POST', '/git/trees', { base_tree: baseTree, tree: entries });
      return data.sha;
    },

    async createCommit(message, tree, parents) {
      const { data } = await call('POST', '/git/commits', { message, tree, parents });
      return data.sha;
    },

    async createBranch(branch, sha) {
      await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha });
    },

    async moveBranch(branch, sha, force) {
      await call('PATCH', `/git/refs/heads/${encodePath(branch)}`, { sha, force });
    },

    // Merges `head` into `base`. Returns the new commit sha, the old one when
    // there was nothing to merge, or null on a conflict.
    async mergeInto(base, head, message) {
      const { status, data } = await call('POST', '/merges', { base, head, commit_message: message }, [201, 204, 409]);
      if (status === 201) return data.sha;
      if (status === 204) return 'up-to-date';
      return null;
    },

    async findOpenPull(branch) {
      const { data } = await call('GET', `/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`);
      return data[0] || null;
    },

    async createPull({ title, head, base, body }) {
      const { data } = await call('POST', '/pulls', { title, head, base, body });
      return data;
    },

    async updatePull(number, fields) {
      const { data } = await call('PATCH', `/pulls/${number}`, fields);
      return data;
    },

    async mergePull(number) {
      const { status } = await call('PUT', `/pulls/${number}/merge`, { merge_method: 'merge' }, [200, 405, 409]);
      return status === 200;
    },
  };
}
