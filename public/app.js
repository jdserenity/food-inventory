const $ = selector => document.querySelector(selector);
let state = { foods: [], groceries: [] };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
async function api(path, options = {}) {
  const token = sessionStorage.getItem('pantry-token') || '';
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  if (response.status === 401) { const entered = prompt('Enter your pantry access token:'); if (entered) { sessionStorage.setItem('pantry-token', entered); return api(path, options); } }
  const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Something went wrong'); return data;
}
function error(error) { $('#message').hidden = false; $('#message').textContent = error.message; }
async function refresh() { state = await api('/api/state'); $('#message').hidden = true; render(); }
function render() {
  const low = state.foods.filter(f => f.quantity <= f.minimum); const pending = state.groceries.filter(g => !g.done);
  $('#food-count').textContent = state.foods.length; $('#inventory-badge').textContent = state.foods.length; $('#low-count').textContent = low.length; $('#grocery-count').textContent = pending.length;
  const query = $('#search').value.toLowerCase(); const foods = state.foods.filter(f => f.name.toLowerCase().includes(query));
  $('#food-list').innerHTML = foods.length ? foods.map(f => `<div class="food-row"><div class="food-icon">✳</div><div class="food-info"><strong>${escape(f.name)}</strong><small>${f.calories ? `${f.calories} cal` : 'No calories yet'} · ${f.protein ? `${f.protein}g protein` : 'No protein yet'} per ${escape(f.unit)}${f.price && f.calories ? ` · $${(f.price / f.calories * 1000).toFixed(2)}/1k cal` : ''}${f.price && f.protein ? ` · $${(f.price / f.protein).toFixed(2)}/g protein` : ''}</small></div><div class="food-amount">${escape(f.quantity)} ${escape(f.unit)}${f.quantity <= f.minimum ? '<span class="low">Running low</span>' : ''}</div><div class="row-actions"><button class="text-button" data-action="consume" data-id="${f.id}">Eat</button><button class="text-button" data-action="edit" data-id="${f.id}">Edit</button><button class="text-button" data-action="shop" data-id="${f.id}">＋ List</button></div></div>`).join('') : `<div class="empty">${query ? 'No foods match your search.' : 'Your pantry is ready for you.<br>Add your first food to get started.'}</div>`;
  $('#grocery-list').innerHTML = state.groceries.length ? state.groceries.map(g => `<div class="grocery-row ${g.done ? 'done' : ''}"><input type="checkbox" aria-label="Mark ${escape(g.name)} as ${g.done ? 'needed' : 'done'}" data-grocery="${g.id}" ${g.done ? 'checked' : ''}><span>${escape(g.name)}</span><button class="icon-button" data-delete-grocery="${g.id}" aria-label="Remove ${escape(g.name)}">×</button></div>`).join('') : '<div class="empty">Your list is clear.<br>Add anything you need to pick up.</div>';
}
$('#search').addEventListener('input', render);
$('#open-food').onclick = () => { $('#food-form').reset(); $('#food-form').elements.id.value = ''; $('#form-title').textContent = 'Add a food'; $('#food-dialog').showModal(); };
$('#close-dialog').onclick = () => $('#food-dialog').close();
$('#food-form').onsubmit = async event => { event.preventDefault(); try { const form = event.currentTarget; const data = Object.fromEntries(new FormData(form)); const id = data.id; delete data.id; await api(id ? `/api/foods/${id}` : '/api/foods', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(data) }); $('#food-dialog').close(); await refresh(); } catch (e) { error(e); } };
$('#grocery-form').onsubmit = async event => { event.preventDefault(); try { await api('/api/groceries', { method: 'POST', body: JSON.stringify({ name: event.currentTarget.elements.name.value }) }); event.currentTarget.reset(); await refresh(); } catch (e) { error(e); } };
$('#food-list').onclick = async event => { const button = event.target.closest('button[data-action]'); if (!button) return; const food = state.foods.find(f => f.id === Number(button.dataset.id)); try {
  if (button.dataset.action === 'edit') { const form = $('#food-form'); for (const [key, value] of Object.entries(food)) if (form.elements[key]) form.elements[key].value = value; $('#form-title').textContent = 'Edit food'; $('#food-dialog').showModal(); }
  if (button.dataset.action === 'consume') { const amount = prompt(`How many ${food.unit} of ${food.name} did you eat?`, '1'); if (amount === null) return; await api(`/api/foods/${food.id}/consume`, { method: 'POST', body: JSON.stringify({ amount }) }); await refresh(); }
  if (button.dataset.action === 'shop') { await api('/api/groceries', { method: 'POST', body: JSON.stringify({ name: food.name }) }); await refresh(); }
} catch (e) { error(e); } };
$('#grocery-list').onchange = async event => { if (!event.target.dataset.grocery) return; try { await api(`/api/groceries/${event.target.dataset.grocery}`, { method: 'PATCH', body: JSON.stringify({ done: event.target.checked }) }); await refresh(); } catch (e) { error(e); } };
$('#grocery-list').onclick = async event => { const id = event.target.dataset.deleteGrocery; if (!id) return; try { await api(`/api/groceries/${id}`, { method: 'DELETE' }); await refresh(); } catch (e) { error(e); } };
refresh().catch(error); if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);
