/* Leaderboard page: podium for the top 3 and the full ranking table. */
'use strict';

let board = [];

function renderPodium(rows) {
  const el = document.getElementById('podium');
  if (rows.length === 0) {
    el.innerHTML = '<div></div><div class="podium-place"><div class="medal">⚖️</div><div class="pname">No scores yet</div><a href="judging.html">Score a team →</a></div><div></div>';
    return;
  }
  const place = (r, cls, medal) => r ? `
    <div class="podium-place ${cls}"><div class="medal">${medal}</div><div class="pname">${esc(r.team_name)}</div>
      ${trackBadge(r.track)}<div class="pscore">${Number(r.avg_score).toFixed(1)}</div><div class="small muted">out of 30 · ${r.reviews} review(s)</div></div>`
    : '<div></div>';
  el.innerHTML = place(rows[1], '', '🥈') + place(rows[0], 'first', '🥇') + place(rows[2], '', '🥉');
}

function renderTable() {
  const track = document.getElementById('leaderboard-track').value;
  const rows = board.filter(r => !track || r.track === track);
  document.getElementById('leaderboard-body').innerHTML = rows.length ? rows.map(r => `
    <tr class="leaderboard-row"><td><b>${r.rank}</b></td><td><b>${esc(r.team_name)}</b><div class="small muted">${esc(r.members)}</div></td>
      <td>${trackBadge(r.track)}</td><td class="num">${r.reviews}</td><td class="num">${r.innovation.toFixed(1)}</td>
      <td class="num">${r.technical.toFixed(1)}</td><td class="num">${r.presentation.toFixed(1)}</td>
      <td class="num"><b>${r.avg_score.toFixed(1)}</b><div class="bar"><span style="width:${(r.avg_score / 30) * 100}%"></span></div></td></tr>`).join('')
    : '<tr><td colspan="8" class="empty">No scored teams yet.</td></tr>';
}

async function loadBoard() {
  try {
    board = await api('/leaderboard');
    renderPodium(board);
    renderTable();
  } catch (err) {
    toast(`Could not load the leaderboard: ${err.message}`, 'error');
  }
}

initPage('leaderboard', async () => {
  const select = document.getElementById('leaderboard-track');
  await fillTracks(select, { includeAll: true }).catch(() => {});
  select.addEventListener('change', renderTable);
  void loadBoard();
  setInterval(loadBoard, 20000);
});
