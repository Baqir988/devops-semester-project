/* Teams page: register, search, filter, edit and delete teams. */
'use strict';

let teams = [];
let searchTimer;

function renderTeams() {
  const container = document.getElementById('teams-container');
  const badge = document.getElementById('team-count-badge');
  badge.textContent = `${teams.length} team${teams.length === 1 ? '' : 's'}`;
  if (teams.length === 0) {
    container.innerHTML = '<div class="empty"><span class="big">🏁</span>No teams found.</div>';
    return;
  }
  container.innerHTML = teams.map(t => `
    <div class="team-item" id="team-${t.id}" data-id="${t.id}">
      <div class="team-head">
        <span class="team-name">${esc(t.team_name)}</span>
        <div class="team-actions">
          <a class="btn btn-ghost btn-sm" href="judging.html?team=${t.id}" title="Score this team">⭐ Score</a>
          <button class="btn btn-edit btn-sm" type="button" data-action="edit" data-id="${t.id}" title="Edit team">✏️ Edit</button>
          <button class="btn btn-danger btn-sm" type="button" data-action="delete" data-id="${t.id}" title="Delete team">🗑 Delete</button>
        </div>
      </div>
      <div class="team-meta">${trackBadge(t.track)}<span class="badge">${memberCount(t.members)} member(s)</span>
        <span class="badge ${t.reviews ? 'badge-green' : ''}">${t.reviews ? `⭐ ${scoreText(t.avg_score)} · ${t.reviews} review(s)` : 'Not judged yet'}</span></div>
      <div class="team-members">👥 ${esc(t.members)}</div>
      <div class="team-idea">${esc(t.project_idea)}</div>
      <div class="team-foot"><span>Registered ${esc(fmtDate(t.registered_at))}</span><span>#${t.id}</span></div>
    </div>`).join('');
}

async function loadTeams() {
  const params = new URLSearchParams();
  const search = document.getElementById('search').value.trim();
  const track = document.getElementById('track-filter').value;
  if (search) params.set('search', search);
  if (track) params.set('track', track);
  try {
    teams = await api(`/teams${params.toString() ? '?' + params : ''}`);
    renderTeams();
  } catch (err) {
    document.getElementById('teams-container').innerHTML = `<div class="empty">⚠️ ${esc(err.message)}</div>`;
  }
}

async function registerTeam(e) {
  e.preventDefault();
  const btn = document.getElementById('submit-btn');
  const text = document.getElementById('submit-text');
  btn.disabled = true;
  text.textContent = 'Registering...';
  const body = {
    team_name: document.getElementById('team-name').value.trim(),
    members: document.getElementById('members').value.trim(),
    project_idea: document.getElementById('project-idea').value.trim(),
    track: document.getElementById('track').value,
  };
  try {
    await api('/teams', { method: 'POST', body });
    toast(`🎉 "${body.team_name}" registered successfully!`);
    e.target.reset();
    await loadTeams();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    text.textContent = 'Register Team';
  }
}

function openEdit(id) {
  const t = teams.find(x => x.id === id);
  if (!t) return;
  document.getElementById('edit-id').value = t.id;
  document.getElementById('edit-name').value = t.team_name;
  document.getElementById('edit-members').value = t.members;
  document.getElementById('edit-track').value = t.track;
  document.getElementById('edit-idea').value = t.project_idea;
  document.getElementById('edit-dialog').showModal();
}

async function saveEdit(e) {
  e.preventDefault();
  const id = Number(document.getElementById('edit-id').value);
  const body = {
    team_name: document.getElementById('edit-name').value.trim(),
    members: document.getElementById('edit-members').value.trim(),
    track: document.getElementById('edit-track').value,
    project_idea: document.getElementById('edit-idea').value.trim(),
  };
  try {
    await api(`/teams/${id}`, { method: 'PUT', body });
    document.getElementById('edit-dialog').close();
    toast(`✅ "${body.team_name}" updated`);
    await loadTeams();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  }
}

async function deleteTeam(id) {
  const t = teams.find(x => x.id === id);
  if (!t || !confirm(`Delete "${t.team_name}" and all its scores?`)) return;
  try {
    await api(`/teams/${id}`, { method: 'DELETE' });
    toast(`🗑 "${t.team_name}" removed`);
    await loadTeams();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  }
}

initPage('teams', async () => {
  await Promise.all([
    fillTracks(document.getElementById('track')),
    fillTracks(document.getElementById('edit-track')),
    fillTracks(document.getElementById('track-filter'), { includeAll: true }),
  ]).catch(() => toast('Could not load the tracks', 'error'));
  document.getElementById('register-form').addEventListener('submit', registerTeam);
  document.getElementById('edit-form').addEventListener('submit', saveEdit);
  document.getElementById('edit-cancel').addEventListener('click', () => document.getElementById('edit-dialog').close());
  document.getElementById('track-filter').addEventListener('change', loadTeams);
  document.getElementById('search').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadTeams, 250);
  });
  document.getElementById('teams-container').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'edit') openEdit(id);
    if (btn.dataset.action === 'delete') void deleteTeam(id);
  });
  void loadTeams();
});
