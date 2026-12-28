/* DevOps page: live status of the 3 tiers, where the app runs, and links to every tool. */
'use strict';

const STAGES = ['Checkout', 'SonarQube scan', 'Build images', 'UI tests', 'Trivy scan', 'Push images', 'Deploy', 'Verify'];
const ENDPOINTS = ['/api/health', '/api/info', '/api/stats', '/api/teams', '/api/leaderboard', '/api/schedule'];

function setBadge(id, ok, okText, badText) {
  const el = document.getElementById(id);
  el.className = `badge ${ok ? 'badge-green' : 'badge-red'}`;
  el.textContent = ok ? okText : badText;
}

function describeHost() {
  const host = location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    if (location.port === '30080') return 'My PC: Kubernetes (kind cluster), NodePort 30080';
    if (location.port === '8081') return 'My PC: Docker Compose, port 8081';
    return `My PC, port ${location.port || 80}`;
  }
  if (host === '3.27.213.250') return 'AWS EC2 app server (Docker Compose)'; // NOSONAR: the app server's public IP, only used as a label
  return host;
}

function formatUptime(s) {
  const d = Math.floor(s / 86400); const h = Math.floor(s / 3600) % 24; const m = Math.floor(s / 60) % 60;
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}

async function loadInfo() {
  document.getElementById('info-url').textContent = location.origin;
  document.getElementById('info-where').textContent = describeHost();
  try {
    const [info, health] = await Promise.all([api('/info'), api('/health').catch(() => ({ db: 'disconnected' }))]);
    document.getElementById('info-version').textContent = info.version;
    document.getElementById('info-hostname').textContent = `${info.hostname} (${info.environment})`;
    document.getElementById('info-uptime').textContent = formatUptime(info.uptime_seconds);
    document.getElementById('info-node').textContent = info.node;
    setBadge('tier-backend', true, `Healthy · ${info.environment}`, '');
    setBadge('tier-database', health.db === 'connected', 'Connected', 'Disconnected');
  } catch {
    setBadge('tier-backend', false, '', 'Not reachable');
    setBadge('tier-database', false, '', 'Unknown');
  }
}

function renderLinks(id, links) {
  document.getElementById(id).innerHTML = links.map(([icon, label, url]) => `
    <a class="link-card" href="${esc(url)}" target="_blank" rel="noopener"><span class="li">${icon}</span>
      <span><b>${esc(label)}</b><span>${esc(url)}</span></span></a>`).join('');
}

initPage('devops', () => {
  document.getElementById('pipeline').innerHTML = STAGES.map((s, i) =>
    `${i ? '<span class="sep">→</span>' : ''}<span class="step">${esc(s)}</span>`).join('');
  document.getElementById('api-links').innerHTML = ENDPOINTS.map(p =>
    `<a class="step" href="${p}" target="_blank" rel="noopener">${p}</a>`).join('');
  renderLinks('links-cloud', LINKS.cloud);
  renderLinks('links-github', LINKS.github);
  renderLinks('links-local', LINKS.local);
  renderLinks('links-aws', LINKS.aws);
  document.getElementById('refresh-info').addEventListener('click', loadInfo);
  void loadInfo();
});
