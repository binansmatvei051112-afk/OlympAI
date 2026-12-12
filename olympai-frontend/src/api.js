const TOKEN_KEY = 'olympai_token';
const API_BASE = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? '/api' : '')
).replace(/\/$/, '');

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    const msg = typeof first === 'string' ? first : first?.msg;
    if (msg) return msg.replace(/^Value error,\s*/i, '');
  }
  if (typeof data.message === 'string') return data.message;
  return fallback;
}

async function apiRequest(path, options = {}) {
  const { body, headers = {}, auth = true, ...rest } = options;
  const finalHeaders = { ...headers };

  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getToken();
    if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const err = new Error('Не удалось связаться с сервером. Проверь, запущен ли бэкенд.');
    err.status = 0;
    throw err;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const err = new Error(extractErrorMessage(data, `Ошибка сервера (${response.status})`));
    err.status = response.status;
    throw err;
  }

  return data;
}

export function loginWithCode(code) {
  return apiRequest('/auth/login-code', {
    method: 'POST',
    auth: false,
    body: { code },
  });
}

export function registerWeb(username, password) {
  return apiRequest('/auth/register', {
    method: 'POST',
    auth: false,
    body: { username, password },
  });
}

export function loginWeb(username, password) {
  return apiRequest('/auth/login', {
    method: 'POST',
    auth: false,
    body: { username, password },
  });
}

export function logoutWeb() {
  return apiRequest('/auth/logout', {
    method: 'POST',
  });
}

export function requestLinkTelegramCode() {
  return apiRequest('/auth/link-telegram-code', {
    method: 'POST',
  });
}

export function getMe() {
  return apiRequest('/users/me');
}

export function getMyStats() {
  return apiRequest('/users/me/stats');
}

export function getMySolved() {
  return apiRequest('/users/me/solved');
}

export function getMySubmissions({ problemId, limit = 15 } = {}) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  if (problemId) params.set('problem_id', problemId);
  return apiRequest(`/users/me/submissions?${params.toString()}`);
}

export function getMyAnalytics() {
  return apiRequest('/users/me/analytics');
}

export function getProblems({
  page = 1,
  perPage = 20,
  ratingMin,
  ratingMax,
  tag,
  search,
  solveStatus,
} = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('per_page', String(perPage));
  if (ratingMin !== undefined && ratingMin !== '') params.set('rating_min', String(ratingMin));
  if (ratingMax !== undefined && ratingMax !== '') params.set('rating_max', String(ratingMax));
  if (tag) params.set('tag', tag);
  if (search && search.trim()) params.set('search', search.trim());
  if (solveStatus && solveStatus !== 'all') params.set('solve_status', solveStatus);
  return apiRequest(`/problems?${params.toString()}`, { auth: Boolean(solveStatus && solveStatus !== 'all') });
}

export function getRandomProblem({ ratingMin, ratingMax, tag } = {}) {
  const params = new URLSearchParams();
  if (ratingMin !== undefined && ratingMin !== '') params.set('rating_min', String(ratingMin));
  if (ratingMax !== undefined && ratingMax !== '') params.set('rating_max', String(ratingMax));
  if (tag) params.set('tag', tag);
  const query = params.toString();
  return apiRequest(`/problems/random${query ? `?${query}` : ''}`, { auth: false });
}

export function getProblem(cfId) {
  return apiRequest(`/problems/${encodeURIComponent(cfId)}`);
}

export function submitSolution({ problemId, language, code, participationId = null }) {
  const body = { problem_id: problemId, language, code };
  if (participationId !== null && participationId !== undefined) {
    body.participation_id = participationId;
  }
  return apiRequest('/submit', {
    method: 'POST',
    body,
  });
}

export function getSubmission(submissionId) {
  return apiRequest(`/submission/${submissionId}`);
}

export function getHint(submissionId) {
  return apiRequest(`/submission/${submissionId}/hint`, {
    method: 'POST',
  });
}

export function runCustomCode({ language, code, stdin = '', problemId } = {}) {
  return apiRequest('/run', {
    method: 'POST',
    body: {
      language,
      code,
      stdin,
      problem_id: problemId || null,
    },
  });
}

export function getCustomRun(runId) {
  return apiRequest(`/run/${encodeURIComponent(runId)}`);
}

export function getContests() {
  return apiRequest('/contests');
}

export function startVirtualContest(division) {
  return apiRequest('/contests/virtual', {
    method: 'POST',
    body: { division },
  });
}

export function joinScheduledContest(contestId) {
  return apiRequest(`/contests/${contestId}/join`, {
    method: 'POST',
  });
}

export function getContest(contestId) {
  return apiRequest(`/contests/${contestId}`);
}

export function finishContest(contestId) {
  return apiRequest(`/contests/${contestId}/finish`, {
    method: 'POST',
  });
}

export function getContestStandings(contestId) {
  return apiRequest(`/contests/${contestId}/standings`);
}
