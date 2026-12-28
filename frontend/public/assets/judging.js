/* Judging page: score a team on three criteria and see the latest scores. */
'use strict';

const CRITERIA = ['innovation', 'technical', 'presentation'];

function updateTotal() {
  let total = 0;
  for (const c of CRITERIA) {
    const v = Number(document.getElementById(c).value);
    document.getElementById(`${c}-out`).textContent = v;
    total += v;
  }
  document.getElementById('score-total').textContent = total;
}

async function loadTeamOptions() {
  const select = document.getElementById('score-team');
  const teams = await api('/teams');
  const wanted = new URLSearchParams(location.search).get('team');
  select.innerHTML = teams.length
    ? '<option value="">Choose a team…</option>' + teams.map(t => `<option value="${t.id}">${esc(t.team_name)} · ${esc(t.track)}</option>`).join('')
    : '<option value="">No teams registered yet</option>';
  if (wanted) select.value = wanted;
}

async function loadScores() {
  const body = document.getElementById('scores-body');
  try {
    const scores = await api('/scores');
    body.innerHTML = scores.length ? scores.map(s => `
      <tr><td><b>${esc(s.team_name)}</b>${s.comment ? `<div class="small muted">“${esc(s.comment)}”</div>` : ''}</td>
        <td>${esc(s.judge_name)}<div class="small muted">${esc(fmtDate(s.created_at))}</div></td>
        <td class="num">${s.innovation}</td><td class="num">${s.technical}</td><td class="num">${s.presentation}</td>
        <td class="num"><b>${s.total}</b></td></tr>`).join('')
      : '<tr><td colspan="6" class="empty">No scores yet.</td></tr>';
  } catch (err) {
    body.innerHTML = `<tr><td colspan="6" class="empty">⚠️ ${esc(err.message)}</td></tr>`;
  }
}

async function submitScore(e) {
  e.preventDefault();
  const select = document.getElementById('score-team');
  if (!select.value) { toast('Please choose a team', 'error'); return; }
  const body = {
    team_id: Number(select.value),
    judge_name: document.getElementById('judge-name').value.trim(),
    comment: document.getElementById('score-comment').value.trim(),
  };
  for (const c of CRITERIA) body[c] = Number(document.getElementById(c).value);
  const btn = document.getElementById('score-submit');
  btn.disabled = true;
  try {
    const saved = await api('/scores', { method: 'POST', body });
    toast(`⭐ Score saved: ${saved.total} / 30 for ${select.options[select.selectedIndex].text.split(' · ')[0]}`);
    document.getElementById('score-comment').value = '';
    await loadScores();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
  }
}

initPage('judging', async () => {
  for (const c of CRITERIA) document.getElementById(c).addEventListener('input', updateTotal);
  updateTotal();
  document.getElementById('score-form').addEventListener('submit', submitScore);
  try { await loadTeamOptions(); } catch (err) { toast(err.message, 'error'); }
  void loadScores();
});
