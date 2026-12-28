/* Schedule page: event timeline and announcements. */
'use strict';

async function loadSchedule() {
  const el = document.getElementById('schedule-list');
  try {
    const items = await api('/schedule');
    const now = Date.now();
    el.innerHTML = items.length ? items.map(i => `
      <div class="schedule-item ${new Date(i.starts_at).getTime() < now ? 'past' : ''}" data-id="${i.id}">
        <div class="when">${esc(fmtWallClock(i.starts_at))}</div>
        <div class="what">${esc(i.title)}<button class="btn btn-danger btn-sm" type="button" data-action="delete-item" data-id="${i.id}" title="Remove">✕</button></div>
        ${i.location ? `<div class="where">📍 ${esc(i.location)}</div>` : ''}
        ${i.description ? `<div class="desc">${esc(i.description)}</div>` : ''}
      </div>`).join('') : '<div class="empty">No schedule items yet.</div>';
  } catch (err) {
    el.innerHTML = `<div class="empty">⚠️ ${esc(err.message)}</div>`;
  }
}

async function loadAnnouncements() {
  const el = document.getElementById('announcement-list');
  try {
    const items = await api('/announcements');
    el.innerHTML = items.length ? items.map(a => `
      <div class="announcement ${a.priority === 'important' ? 'important' : ''}">${esc(a.message)}
        <div class="meta"><span>${a.priority === 'important' ? '<span class="badge badge-amber">Important</span> ' : ''}${esc(fmtDate(a.created_at))}</span>
          <button class="btn btn-danger btn-sm" type="button" data-action="delete-announcement" data-id="${a.id}" title="Remove">✕</button></div></div>`).join('')
      : '<div class="empty"><span class="big">📣</span>No announcements yet.</div>';
  } catch (err) {
    el.innerHTML = `<div class="empty">⚠️ ${esc(err.message)}</div>`;
  }
}

async function addItem(e) {
  e.preventDefault();
  const body = {
    title: document.getElementById('schedule-title').value.trim(),
    starts_at: document.getElementById('schedule-time').value,
    location: document.getElementById('schedule-location').value.trim(),
    description: document.getElementById('schedule-description').value.trim(),
  };
  try {
    await api('/schedule', { method: 'POST', body });
    toast(`🗓️ "${body.title}" added to the schedule`);
    e.target.reset();
    void loadSchedule();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  }
}

async function postAnnouncement(e) {
  e.preventDefault();
  const body = {
    message: document.getElementById('announcement-message').value.trim(),
    priority: document.getElementById('announcement-important').checked ? 'important' : 'normal',
  };
  try {
    await api('/announcements', { method: 'POST', body });
    toast('📣 Announcement posted');
    e.target.reset();
    void loadAnnouncements();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  }
}

async function removeEntry(path, reload) {
  if (!confirm('Remove this entry?')) return;
  try {
    await api(path, { method: 'DELETE' });
    toast('Removed');
    await reload();
  } catch (err) {
    toast(`❌ ${err.message}`, 'error');
  }
}

initPage('schedule', () => {
  document.getElementById('schedule-form').addEventListener('submit', addItem);
  document.getElementById('announcement-form').addEventListener('submit', postAnnouncement);
  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'delete-item') void removeEntry(`/schedule/${btn.dataset.id}`, loadSchedule);
    if (btn.dataset.action === 'delete-announcement') void removeEntry(`/announcements/${btn.dataset.id}`, loadAnnouncements);
  });
  void loadSchedule();
  void loadAnnouncements();
});
