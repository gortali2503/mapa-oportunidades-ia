// =============================================
// MAPA DE OPORTUNIDADES CON IA — app.js
// Usa el SDK oficial de Supabase JS v2
// =============================================

// ── Inicializar cliente Supabase (SDK oficial) ──
const SUPABASE_URL = 'https://zaczeytiqoytwztjohrs.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InphY3pleXRpcW95dHd6dGpvaHJzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1MDg3MTcsImV4cCI6MjA5NzA4NDcxN30.shUaHypDV5qpgujaIGAy8ed3jydeQzKCLAwJ0l4VoWc';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Estado global ──
let allOpportunities = [];

// ── Referencias DOM ──
const cardsGrid       = document.getElementById('cardsGrid');
const resultsCount    = document.getElementById('resultsCount');
const modalOverlay    = document.getElementById('modalOverlay');
const openModalBtn    = document.getElementById('openModalBtn');
const closeModalBtn   = document.getElementById('closeModalBtn');
const cancelBtn       = document.getElementById('cancelBtn');
const opportunityForm = document.getElementById('opportunityForm');
const submitBtn       = document.getElementById('submitBtn');
const submitBtnText   = document.getElementById('submitBtnText');
const toast           = document.getElementById('toast');
const filterCity      = document.getElementById('filterCity');
const filterCountry   = document.getElementById('filterCountry');
const filterCategory  = document.getElementById('filterCategory');
const applyFiltersBtn = document.getElementById('applyFilters');
const clearFiltersBtn = document.getElementById('clearFilters');
const statTotal       = document.getElementById('statTotal');
const statCities      = document.getElementById('statCities');
const statLikes       = document.getElementById('statLikes');

// =============================================
// FETCH: Cargar oportunidades desde Supabase
// =============================================
async function loadOpportunities() {
  showLoading();
  try {
    const { data, error } = await db
      .from('opportunities')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    allOpportunities = data || [];
    updateStats();
    applyFilters();
  } catch (err) {
    console.error('Error cargando oportunidades:', err);
    showError('No se pudieron cargar las oportunidades: ' + err.message);
  }
}

// =============================================
// INSERT: Publicar nueva oportunidad
// =============================================
async function publishOpportunity(formData) {
  const { data, error } = await db
    .from('opportunities')
    .insert([formData])
    .select();

  if (error) throw error;
  return data;
}

// =============================================
// UPDATE: Dar like (incrementar en Supabase)
// =============================================
async function likeOpportunity(id, newLikes) {
  const { error } = await db
    .from('opportunities')
    .update({ likes: newLikes })
    .eq('id', id);

  if (error) throw error;
}

// =============================================
// STATS
// =============================================
function updateStats() {
  const total = allOpportunities.length;
  const cities = new Set(allOpportunities.map(o => o.city)).size;
  const likes  = allOpportunities.reduce((sum, o) => sum + (o.likes || 0), 0);
  animateNumber(statTotal, total);
  animateNumber(statCities, cities);
  animateNumber(statLikes, likes);
}

function animateNumber(el, target) {
  const duration = 800;
  const start = parseInt(el.textContent) || 0;
  const startTime = performance.now();
  const update = (now) => {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if (progress < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}

// =============================================
// RENDER: Mostrar cards
// =============================================
function renderCards(opportunities) {
  cardsGrid.innerHTML = '';

  if (!opportunities || opportunities.length === 0) {
    cardsGrid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🔍</div>
        <h3>No se encontraron oportunidades</h3>
        <p>Intenta con otros filtros o ¡sé el primero en publicar una!</p>
      </div>`;
    resultsCount.textContent = '0 resultados';
    return;
  }

  resultsCount.textContent = `${opportunities.length} oportunidad${opportunities.length !== 1 ? 'es' : ''}`;

  opportunities.forEach((op, index) => {
    const card = createCard(op, index);
    cardsGrid.appendChild(card);
  });
}

function createCard(op, index) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.animationDelay = `${index * 60}ms`;

  const potentialClass = getPotentialClass(op.potential);
  const date = formatDate(op.created_at);
  const currentLikes = op.likes || 0;

  card.innerHTML = `
    <div class="card-top">
      <div class="card-badges">
        <span class="badge badge-category">${escapeHtml(op.category)}</span>
        <span class="badge ${potentialClass}">${escapeHtml(op.potential)}</span>
      </div>
    </div>
    <div>
      <h3 class="card-name">${escapeHtml(op.name)}</h3>
      <div class="card-location">
        📍 <span>${escapeHtml(op.city)}</span>, ${escapeHtml(op.country)}
      </div>
    </div>
    <div class="card-section">
      <div class="card-label label-problem">⚠️ Problema</div>
      <p class="card-text">${escapeHtml(op.problem)}</p>
    </div>
    <div class="card-section">
      <div class="card-label label-solution">🤖 Solución con IA</div>
      <p class="card-text">${escapeHtml(op.ai_solution)}</p>
    </div>
    <div class="card-footer">
      <span class="card-date">📅 ${date}</span>
      <button class="like-btn" data-id="${op.id}" data-likes="${currentLikes}">
        <span class="heart">❤️</span>
        <span class="like-count">${currentLikes}</span>
      </button>
    </div>
  `;

  // Evento like — siempre lee el valor actual del data-attribute
  const likeBtn = card.querySelector('.like-btn');
  likeBtn.addEventListener('click', () => {
    const storedLikes = parseInt(likeBtn.getAttribute('data-likes')) || 0;
    handleLike(op.id, storedLikes, likeBtn);
  });

  return card;
}

// =============================================
// HANDLE LIKE
// =============================================
async function handleLike(id, currentLikes, btn) {
  // Evitar doble-click mientras se procesa
  if (btn.disabled) return;
  btn.disabled = true;

  const countEl = btn.querySelector('.like-count');
  const newLikes = currentLikes + 1;

  // Optimistic UI: mostrar nuevo valor inmediatamente
  countEl.textContent = newLikes;
  btn.setAttribute('data-likes', newLikes);
  btn.classList.add('liked');

  try {
    await likeOpportunity(id, newLikes);

    // Actualizar array local
    const op = allOpportunities.find(o => o.id === id);
    if (op) op.likes = newLikes;
    updateStats();

    showToast('¡Like registrado! ❤️', 'success');
    console.log(`✅ Like guardado en Supabase: id=${id}, likes=${newLikes}`);
  } catch (err) {
    // Revertir si falló
    console.error('❌ Error al dar like:', err.message);
    countEl.textContent = currentLikes;
    btn.setAttribute('data-likes', currentLikes);
    btn.classList.remove('liked');
    showToast('Error al guardar el like: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// =============================================
// FILTROS
// =============================================
function applyFilters() {
  const city     = filterCity.value.trim().toLowerCase();
  const country  = filterCountry.value.trim().toLowerCase();
  const category = filterCategory.value;

  const filtered = allOpportunities.filter(op => {
    const matchCity     = !city     || op.city.toLowerCase().includes(city);
    const matchCountry  = !country  || op.country.toLowerCase().includes(country);
    const matchCategory = !category || op.category === category;
    return matchCity && matchCountry && matchCategory;
  });

  renderCards(filtered);
}

function clearFilters() {
  filterCity.value    = '';
  filterCountry.value = '';
  filterCategory.value = '';
  applyFilters();
}

// =============================================
// MODAL
// =============================================
function openModal() {
  modalOverlay.classList.add('active');
  document.body.style.overflow = 'hidden';
  setTimeout(() => document.getElementById('inputName').focus(), 300);
}

function closeModal() {
  modalOverlay.classList.remove('active');
  document.body.style.overflow = '';
  opportunityForm.reset();
}

// =============================================
// SUBMIT FORM
// =============================================
opportunityForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = {
    name:        document.getElementById('inputName').value.trim(),
    city:        document.getElementById('inputCity').value.trim(),
    country:     document.getElementById('inputCountry').value.trim(),
    problem:     document.getElementById('inputProblem').value.trim(),
    ai_solution: document.getElementById('inputSolution').value.trim(),
    category:    document.getElementById('inputCategory').value,
    potential:   document.getElementById('inputPotential').value,
    likes:       0,
  };

  // Validación
  const emptyField = Object.entries(formData).find(([k, v]) => k !== 'likes' && !v);
  if (emptyField) {
    showToast('Por favor completa todos los campos.', 'error');
    return;
  }

  submitBtn.disabled = true;
  submitBtnText.textContent = 'Publicando...';

  try {
    await publishOpportunity(formData);
    closeModal();
    showToast('✅ ¡Oportunidad publicada! Ya es visible para todos.', 'success');
    await loadOpportunities();
  } catch (err) {
    console.error('Error publicando:', err);
    showToast('Error al publicar: ' + err.message, 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtnText.textContent = 'Publicar oportunidad';
  }
});

// =============================================
// HELPERS
// =============================================
function showLoading() {
  cardsGrid.innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <p>Cargando oportunidades desde Supabase...</p>
    </div>`;
  resultsCount.textContent = 'Cargando...';
}

function showError(msg) {
  cardsGrid.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">⚠️</div>
      <h3>Error de conexión</h3>
      <p>${msg}</p>
    </div>`;
}

function showToast(message, type = 'success') {
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('show'), 3500);
}

function getPotentialClass(potential) {
  if (!potential) return 'badge-potential-low';
  if (potential.includes('Alto')) return 'badge-potential-high';
  if (potential.includes('Medio')) return 'badge-potential-mid';
  return 'badge-potential-low';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('es-ES', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(String(str)));
  return div.innerHTML;
}

// =============================================
// EVENT LISTENERS
// =============================================
openModalBtn.addEventListener('click', openModal);
closeModalBtn.addEventListener('click', closeModal);
cancelBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalOverlay.classList.contains('active')) closeModal();
});
applyFiltersBtn.addEventListener('click', applyFilters);
clearFiltersBtn.addEventListener('click', clearFilters);
filterCity.addEventListener('keyup',    (e) => { if (e.key === 'Enter') applyFilters(); });
filterCountry.addEventListener('keyup', (e) => { if (e.key === 'Enter') applyFilters(); });

// =============================================
// INIT
// =============================================
document.addEventListener('DOMContentLoaded', () => {
  loadOpportunities();
  // Auto-refresh cada 30s para ver lo que publican otras personas
  setInterval(loadOpportunities, 30000);
});
