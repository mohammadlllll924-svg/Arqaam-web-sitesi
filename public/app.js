const cards = [...document.querySelectorAll('.service-card')];
const search = document.querySelector('#search');
const region = document.querySelector('#country-filter');
const emptyState = document.querySelector('#empty-state');
const filters = [...document.querySelectorAll('.filter')];
let category = 'all';
let toastTimer;

function updateCards() {
  const term = search.value.trim().toLocaleLowerCase('ar');
  let visible = 0;
  for (const card of cards) {
    const matchesText = card.dataset.name.toLocaleLowerCase('ar').includes(term);
    const matchesRegion = region.value === 'all' || card.dataset.region === region.value;
    const matchesCategory = category === 'all' || card.dataset.category === category;
    const show = matchesText && matchesRegion && matchesCategory;
    card.hidden = !show;
    if (show) visible += 1;
  }
  emptyState.hidden = visible !== 0;
}

search.addEventListener('input', updateCards);
region.addEventListener('change', updateCards);
filters.forEach((button) => button.addEventListener('click', () => {
  category = button.dataset.category;
  filters.forEach((item) => item.classList.toggle('active', item === button));
  updateCards();
}));

document.querySelectorAll('.demo-button').forEach((button) => button.addEventListener('click', () => {
  const toast = document.querySelector('#toast');
  toast.textContent = `«${button.dataset.service}» خدمة توضيحية فقط — لا يوجد حجز أو رقم حقيقي.`;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}));
