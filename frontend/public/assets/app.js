/* Shared code for every page: menu, API helper, health badge, toast, formatting. */
'use strict';

const API = '/api';
const EVENT_NAME = 'HackFest 2027';
const EVENT_START = new Date('2027-01-15T09:00:00+05:00');

const PAGES = [
  ['dashboard', 'index.html', 'Dashboard'],
  ['teams', 'teams.html', 'Teams'],
  ['judging', 'judging.html', 'Judging'],
  ['leaderboard', 'leaderboard.html', 'Leaderboard'],
  ['schedule', 'schedule.html', 'Schedule'],
  ['devops', 'devops.html', 'DevOps'],
];

// Every place the project runs, shown on the DevOps page and in the footer.
// The lab servers on AWS have public IPs but no TLS certificate, so their links are plain http (reviewed).
const LINKS = {
  cloud: [
    ['🌐', 'Website on AWS EC2', 'http://3.27.213.250'], // NOSONAR: lab server without a TLS certificate
    ['📊', 'Grafana (monitoring server)', 'http://16.176.167.147:3000/d/hackathon-overview'], // NOSONAR: lab server without TLS
    ['🔥', 'Prometheus', 'http://16.176.167.147:9090/alerts'], // NOSONAR: lab server without TLS
    ['🚨', 'Alertmanager', 'http://16.176.167.147:9093'], // NOSONAR: lab server without TLS
  ],
  github: [
    ['📁', 'GitHub repository', 'https://github.com/Baqir988/devops-semester-project'],
    ['🌿', 'Branches', 'https://github.com/Baqir988/devops-semester-project/branches/all'],
    ['🔀', 'Pull requests', 'https://github.com/Baqir988/devops-semester-project/pulls?q=is%3Apr'],
    ['⚙️', 'GitHub Actions (CI/CD)', 'https://github.com/Baqir988/devops-semester-project/actions'],
  ],
  local: [
    ['🧰', 'Jenkins pipeline', 'http://localhost:8080/job/hackathon-devops/'],
    ['🛡️', 'SonarQube', 'http://localhost:9000/dashboard?id=hackathon-devops'],
    ['☸️', 'Website on Kubernetes', 'http://localhost:30080'],
    ['📈', 'Grafana on Kubernetes', 'http://localhost:32000/d/hackathon-overview'],
    ['🔥', 'Prometheus on Kubernetes', 'http://localhost:32090/alerts'],
    ['🐳', 'Website on Docker Compose', 'http://localhost:8081'],
  ],
  aws: [
    ['🖥️', 'EC2 servers', 'https://ap-southeast-2.console.aws.amazon.com/ec2/home?region=ap-southeast-2#Instances:'],
    ['📦', 'ECR images', 'https://ap-southeast-2.console.aws.amazon.com/ecr/private-registry/repositories?region=ap-southeast-2'],
    ['🚢', 'ECS cluster', 'https://ap-southeast-2.console.aws.amazon.com/ecs/v2/clusters?region=ap-southeast-2'],
  ],
};

// ── Safe HTML ──
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ── API helper: returns JSON or throws an Error with the server's message ──
async function api(path, options = {}) {
  const init = { ...options, headers: { Accept: 'application/json', ...(options.headers || {}) } };
  if (options.body !== undefined && typeof options.body !== 'string') {
    init.body = JSON.stringify(options.body);
    init.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API}${path}`, init);
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

// ── Toast message ──
let toastTimer;
function toast(message, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 3500);
}

// ── Formatting ──
function fmtDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// Schedule times are wall-clock strings like 2027-01-15T13:00
function fmtWallClock(value) {
  const [date, time] = String(value).split('T');
  const d = new Date(`${date}T00:00:00`);
  const day = Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${time || ''}`;
}
function scoreText(avg) {
  return avg === null || avg === undefined ? '—' : `${Number(avg).toFixed(1)} / 30`;
}
function memberCount(members) {
  return String(members || '').split(',').map(m => m.trim()).filter(Boolean).length;
}
function trackBadge(track) {
  return `<span class="badge badge-cyan">${esc(track)}</span>`;
}

// Animate a number counting up
function animateNumber(id, target, decimals = 0) {
  const el = document.getElementById(id);
  if (!el) return;
  const start = Number(el.dataset.value || 0);
  el.dataset.value = target;
  // Animation frames do not run in a background tab, so show the final number straight away there
  if (document.hidden) {
    el.textContent = Number(target).toFixed(decimals);
    return;
  }
  const steps = 20;
  let i = 0;
  const tick = () => {
    i += 1;
    const v = start + ((target - start) * i) / steps;
    el.textContent = i >= steps ? Number(target).toFixed(decimals) : v.toFixed(decimals);
    if (i < steps) requestAnimationFrame(tick);
  };
  tick();
}

// ── Header, footer, health badge ──
function renderChrome(active) {
  const nav = PAGES.map(([key, href, label]) =>
    `<a href="${href}" class="${key === active ? 'active' : ''}" data-page="${key}">${label}</a>`).join('');
  document.getElementById('app-header').innerHTML = `
    <div class="topbar"><div class="topbar-inner">
      <a class="brand" href="index.html"><span class="brand-logo">🚀</span>
        <span>Hackathon Manager<small>${EVENT_NAME}</small></span></a>
      <nav class="nav" aria-label="Main menu">${nav}</nav>
      <div id="status-bar"><span class="status-dot"></span><span id="status-text">Connecting to API...</span></div>
    </div></div>`;
  document.getElementById('app-footer').innerHTML = `
    <div class="footer"><div class="footer-inner">
      <span>3-tier app: Nginx frontend → Node.js API → MySQL · <span id="footer-version">version …</span></span>
      <span><a href="devops.html">DevOps links</a> · <a href="${LINKS.github[0][2]}" target="_blank" rel="noopener">GitHub</a> ·
        <a href="${LINKS.github[3][2]}" target="_blank" rel="noopener">CI/CD</a></span>
    </div></div>`;
  if (!document.getElementById('toast')) {
    const t = document.createElement('div');
    t.id = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
}

async function checkHealth() {
  const bar = document.getElementById('status-bar');
  const text = document.getElementById('status-text');
  try {
    const h = await api('/health');
    if (h.status !== 'ok') throw new Error('unhealthy');
    bar.className = '';
    text.textContent = 'API Connected & Healthy';
    return true;
  } catch {
    bar.className = 'error';
    text.textContent = 'API Unavailable';
    return false;
  }
}

async function loadFooterInfo() {
  try {
    const info = await api('/info');
    document.getElementById('footer-version').textContent = `version ${info.version} · served by ${info.hostname} (${info.environment})`;
  } catch { /* backend down */ }
}

function initPage(active, onReady) {
  renderChrome(active);
  void checkHealth();
  void loadFooterInfo();
  setInterval(checkHealth, 15000);
  if (onReady) void onReady();
}

// Fill a <select> with the competition tracks
async function fillTracks(select, { includeAll = false } = {}) {
  const tracks = await api('/tracks');
  select.innerHTML = (includeAll ? '<option value="">All tracks</option>' : '') +
    tracks.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  return tracks;
}
