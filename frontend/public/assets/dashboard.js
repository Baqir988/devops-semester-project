/* Dashboard: live numbers, top teams, tracks, next events, announcements. */
'use strict';

function renderCountdown() {
  const el = document.getElementById('countdown');
  const ms = EVENT_START.getTime() - Date.now();
  if (ms <= 0) { el.innerHTML = '<div><b>LIVE</b><span>The hackathon has started</span></div>'; return; }
  const parts = [[Math.floor(ms / 86400000), 'days'], [Math.floor(ms / 3600000) % 24, 'hours'],
    [Math.floor(ms / 60000) % 60, 'minutes'], [Math.floor(ms / 1000) % 60, 'seconds']];
  el.innerHTML = parts.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
}

function renderTracks(byTrack) {
  const max = Math.max(1, ...byTrack.map(t => t.count));
  document.getElementById('track-chart').innerHTML = byTrack.map(t => `
    <div class="track-row"><span>${esc(t.track)}</span>
      <div class="bar"><span style="width:${(t.count / max) * 100}%"></span></div>
      <b class="num">${t.count}</b></div>`).join('');
}

function renderTop(rows) {
  const el = document.getElementById('top-teams');
  if (rows.length === 0) {
    el.innerHTML = '<div class="empty"><span class="big">⚖️</span>No scores yet. <a href="judging.html">Score a team</a>.</div>';
    return;
  }
  const medals = ['🥇', '🥈', '🥉'];
  el.innerHTML = `<table><tbody>${rows.slice(0, 5).map(r => `
    <tr><td>${medals[r.rank - 1] || '#' + r.rank}</td><td><b>${esc(r.team_name)}</b><br>${trackBadge(r.track)}</td>
    <td class="num"><b>${scoreText(r.avg_score)}</b><br><span class="small muted">${r.reviews} review(s)</span></td></tr>`).join('')}</tbody></table>`;
}

function renderEvents(items) {
  const now = Date.now();
  const upcoming = items.filter(i => new Date(i.starts_at).getTime() >= now);
  const list = (upcoming.length ? upcoming : items).slice(0, 4);
  document.getElementById('next-events').innerHTML = list.length ? list.map(i => `
    <div class="schedule-item"><div class="when">${esc(fmtWallClock(i.starts_at))}</div>
      <div class="what">${esc(i.title)}</div><div class="where">${esc(i.location)}</div></div>`).join('')
    : '<div class="empty">No schedule items yet.</div>';
}

function renderAnnouncements(items) {
  document.getElementById('latest-announcements').innerHTML = items.length ? items.slice(0, 3).map(a => `
    <div class="announcement ${a.priority === 'important' ? 'important' : ''}">${esc(a.message)}
      <div class="meta"><span>${a.priority === 'important' ? '<span class="badge badge-amber">Important</span>' : ''}</span><span>${esc(fmtDate(a.created_at))}</span></div></div>`).join('')
    : '<div class="empty"><span class="big">📣</span>No announcements yet.</div>';
}

function renderRecent(teams) {
  document.getElementById('recent-teams').innerHTML = teams.length ? teams.slice(0, 3).map(t => `
    <div class="team-item"><div class="team-head"><span class="team-name">${esc(t.team_name)}</span>${trackBadge(t.track)}</div>
      <div class="team-members">👥 ${esc(t.members)}</div><div class="team-idea">${esc(t.project_idea)}</div></div>`).join('')
    : '<div class="empty"><span class="big">🏁</span>No teams yet. <a href="teams.html">Register the first one</a>!</div>';
}

async function loadDashboard() {
  try {
    const [stats, leaderboard, schedule, announcements, teams] = await Promise.all([
      api('/stats'), api('/leaderboard'), api('/schedule'), api('/announcements'), api('/teams')]);
    animateNumber('stat-teams', stats.teams);
    animateNumber('stat-members', stats.members);
    animateNumber('stat-scores', stats.scores);
    animateNumber('stat-avg', stats.average_score || 0, 1);
    renderTracks(stats.by_track);
    renderTop(leaderboard);
    renderEvents(schedule);
    renderAnnouncements(announcements);
    renderRecent(teams);
  } catch (err) {
    toast(`Could not load the dashboard: ${err.message}`, 'error');
  }
}

initPage('dashboard', () => {
  renderCountdown();
  setInterval(renderCountdown, 1000);
  void loadDashboard();
  setInterval(loadDashboard, 30000);
});
