// Configuration
const API_URL = 'http://127.0.0.1:5000/api';

// State
const state = {
    wardrobe: [],
    outfits: [],
    weather: {
        temp: 20,
        condition: 'mild', // hot, mild, cold, rain
        description: 'Sunny'
    }
};

// Utilities
const showToast = (message, type = 'success') => {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icon = type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle';
    toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

const getCategoryIcon = (category) => {
    switch (category) {
        case 'top': return 'fa-shirt';
        case 'bottom': return 'fa-socks';
        case 'outerwear': return 'fa-user-tie';
        case 'shoes': return 'fa-shoe-prints';
        case 'accessory': return 'fa-glasses';
        default: return 'fa-shirt';
    }
};

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    setupNavigation();
    setupModals();
    setupFilters();
    setupDragAndDrop();

    // Fetch data concurrently
    await Promise.all([
        fetchWeather(),
        fetchData()
    ]);

    updateDashboardStats();
    renderWardrobe();
    renderPlannerDrawer();
}

// Backend Connection
async function fetchData() {
    try {
        const [itemsRes, outfitsRes] = await Promise.all([
            fetch(`${API_URL}/items`).catch(() => null),
            fetch(`${API_URL}/outfits`).catch(() => null)
        ]);

        if (itemsRes && itemsRes.ok) {
            state.wardrobe = await itemsRes.json();
        } else {
            console.warn("Backend not reachable for items. Using empty state.");
        }

        if (outfitsRes && outfitsRes.ok) {
            state.outfits = await outfitsRes.json();
        } else {
            console.warn("Backend not reachable for outfits. Using empty state.");
        }
    } catch (error) {
        console.error("Error fetching data:", error);
    }
}

// Weather Integration (Open-Meteo)
async function fetchWeather() {
    const weatherDisplay = document.getElementById('weather-display');
    weatherDisplay.innerHTML = `<div class="weather-loading"><div class="spinner"></div><span>Fetching local weather...</span></div>`;

    try {
        // Simple fallback coords (e.g. New York)
        let lat = 40.7128;
        let lon = -74.0060;

        // Try to get actual location via IP (free, no API key needed)
        try {
            const locRes = await fetch('http://ip-api.com/json/');
            if (locRes.ok) {
                const locData = await locRes.json();
                lat = locData.lat;
                lon = locData.lon;
            }
        } catch (e) {
            console.log('Location fetch failed, using default coordinates.');
        }

        const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`);
        if (!weatherRes.ok) throw new Error('Weather API failed');

        const weatherData = await weatherRes.json();
        const temp = Math.round(weatherData.current_weather.temperature);
        const code = weatherData.current_weather.weathercode;

        // Simple mapping of WMO Weather interpretation codes
        let condition = 'mild';
        let desc = 'Clear';
        let icon = 'fa-sun';

        if (code === 0) { desc = 'Clear sky'; icon = 'fa-sun'; }
        else if (code <= 3) { desc = 'Partly cloudy'; icon = 'fa-cloud-sun'; }
        else if (code <= 48) { desc = 'Foggy'; icon = 'fa-smog'; }
        else if (code <= 67) { desc = 'Rain'; icon = 'fa-cloud-rain'; condition = 'rain'; }
        else if (code <= 77) { desc = 'Snow'; icon = 'fa-snowflake'; condition = 'cold'; }
        else if (code <= 99) { desc = 'Thunderstorm'; icon = 'fa-cloud-bolt'; condition = 'rain'; }

        if (condition !== 'rain') {
            if (temp >= 25) condition = 'hot';
            else if (temp < 15) condition = 'cold';
        }

        state.weather = { temp, condition, description: desc };

        weatherDisplay.innerHTML = `
            <div class="weather-data">
                <i class="fa-solid ${icon} icon"></i>
                <div class="weather-details">
                    <div class="temp">${temp}°C</div>
                    <div class="desc">${desc}</div>
                </div>
            </div>
        `;
    } catch (error) {
        console.error("Weather fetch error:", error);
        weatherDisplay.innerHTML = `<div class="text-sub text-center py-4">Unable to load weather</div>`;
    }
}

document.getElementById('refresh-weather').addEventListener('click', fetchWeather);

// Navigation
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item[data-view]');
    const views = document.querySelectorAll('.view-section');
    const pageTitle = document.getElementById('page-title');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            const targetId = item.getAttribute('data-view');
            pageTitle.textContent = item.querySelector('span').textContent;

            views.forEach(view => {
                view.classList.remove('active');
                view.classList.add('hidden');
                if (view.id === `view-${targetId}`) {
                    view.classList.remove('hidden');
                    view.classList.add('active');
                }
            });
        });
    });
}

// Modals
function setupModals() {
    const modal = document.getElementById('add-item-modal');
    const form = document.getElementById('add-item-form');

    const openModal = () => modal.classList.add('active');
    const closeModal = () => {
        modal.classList.remove('active');
        form.reset();
    };

    document.getElementById('btn-add-item-header').addEventListener('click', openModal);
    document.getElementById('btn-close-modal').addEventListener('click', closeModal);

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
        btn.disabled = true;

        const newItem = {
            name: document.getElementById('item-name').value,
            category: document.getElementById('item-category').value,
            color: document.getElementById('item-color').value,
            weather: document.getElementById('item-weather').value,
            occasion: document.getElementById('item-occasion').value,
            image: document.getElementById('item-image').value
        };

        try {
            const res = await fetch(`${API_URL}/items`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newItem)
            });

            if (res.ok) {
                const savedItem = await res.json();
                state.wardrobe.unshift(savedItem);
                updateDashboardStats();
                renderWardrobe();
                renderPlannerDrawer();
                showToast('Item added to wardrobe!');
                closeModal();
            } else {
                throw new Error('Failed to save');
            }
        } catch (err) {
            console.error(err);
            // Fallback for demo if backend is offline
            newItem._id = Date.now().toString();
            state.wardrobe.unshift(newItem);
            updateDashboardStats();
            renderWardrobe();
            renderPlannerDrawer();
            showToast('Saved locally (Backend offline)', 'error');
            closeModal();
        } finally {
            btn.innerHTML = 'Save to Wardrobe';
            btn.disabled = false;
        }
    });
}

// Dashboard & Stats
function updateDashboardStats() {
    document.getElementById('stat-tops').textContent = state.wardrobe.filter(i => i.category === 'top').length;
    document.getElementById('stat-bottoms').textContent = state.wardrobe.filter(i => i.category === 'bottom').length;
    document.getElementById('stat-outfits').textContent = state.outfits.length;
}

// Rendering Items
function createItemCard(item, isDraggable = false) {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.dataset.id = item._id;
    card.dataset.category = item.category;

    if (isDraggable) {
        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', item._id);
            setTimeout(() => card.style.opacity = '0.5', 0);
        });
        card.addEventListener('dragend', () => card.style.opacity = '1');
    }

    const deleteBtn = !isDraggable ? `<button class="btn-delete" onclick="deleteItem('${item._id}')"><i class="fa-solid fa-trash"></i></button>` : '';

    const visual = item.image
        ? `<img src="${item.image}" alt="${item.name}">`
        : `<i class="fa-solid ${getCategoryIcon(item.category)}" style="color: ${item.color}"></i>`;

    card.innerHTML = `
        ${deleteBtn}
        <div class="item-image" style="${!item.image ? `background: linear-gradient(135deg, ${item.color}20, ${item.color}40);` : ''}">
            ${visual}
        </div>
        <div class="item-details">
            <div class="item-name" title="${item.name}">${item.name}</div>
            <div class="item-tags">
                <span class="item-tag"><i class="fa-solid fa-cloud-sun mr-1"></i> ${item.weather}</span>
                <span class="item-tag"><i class="fa-solid fa-champagne-glasses mr-1"></i> ${item.occasion}</span>
            </div>
        </div>
    `;
    return card;
}

window.deleteItem = async (id) => {
    if (!confirm('Remove this item from your wardrobe?')) return;

    try {
        const res = await fetch(`${API_URL}/items/${id}`, { method: 'DELETE' });
        if (res.ok) {
            state.wardrobe = state.wardrobe.filter(i => i._id !== id);
            updateDashboardStats();
            renderWardrobe();
            renderPlannerDrawer();
            showToast('Item deleted');
        } else {
            throw new Error('Deletion failed');
        }
    } catch (err) {
        // Fallback
        state.wardrobe = state.wardrobe.filter(i => i._id !== id);
        updateDashboardStats();
        renderWardrobe();
        renderPlannerDrawer();
        showToast('Item deleted locally', 'success');
    }
};

function renderWardrobe() {
    const container = document.getElementById('wardrobe-items-container');
    const activeFilter = document.querySelector('.chip.active').dataset.category;

    container.innerHTML = '';

    let filtered = state.wardrobe;
    if (activeFilter !== 'all') {
        filtered = state.wardrobe.filter(i => i.category === activeFilter);
    }

    if (filtered.length === 0) {
        container.innerHTML = `<div class="text-sub text-center" style="grid-column: 1/-1; padding: 40px;">No items found. Click 'Add Item' to build your wardrobe.</div>`;
        return;
    }

    filtered.forEach(item => {
        container.appendChild(createItemCard(item, false));
    });
}

function setupFilters() {
    document.querySelectorAll('.chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
            document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            e.target.classList.add('active');
            renderWardrobe();
        });
    });

    document.getElementById('drawer-category-filter').addEventListener('change', () => {
        renderPlannerDrawer();
    });
}

// Outfit Planner & Suggestion Logic
function renderPlannerDrawer() {
    const container = document.getElementById('drawer-items-container');
    const filter = document.getElementById('drawer-category-filter').value;

    container.innerHTML = '';
    let filtered = state.wardrobe;
    if (filter !== 'all') {
        filtered = state.wardrobe.filter(i => i.category === filter);
    }

    if (filtered.length === 0) {
        container.innerHTML = `<div class="text-sub text-center w-100 p-3">No items available.</div>`;
    }

    filtered.forEach(item => {
        container.appendChild(createItemCard(item, true));
    });
}

// Drag & Drop Handling
function setupDragAndDrop() {
    const slots = document.querySelectorAll('.canvas-slot');

    slots.forEach(slot => {
        slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => {
            slot.classList.remove('drag-over');
        });
        slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.classList.remove('drag-over');

            const itemId = e.dataTransfer.getData('text/plain');
            const item = state.wardrobe.find(i => i._id === itemId);

            if (item) {
                if (item.category !== slot.dataset.slot) {
                    showToast(`Only ${slot.dataset.slot}s can go here!`, 'error');
                    return;
                }
                fillSlot(slot, item);
            }
        });
    });
}

function fillSlot(slot, item) {
    slot.innerHTML = '';
    slot.classList.add('has-item');

    const visual = item.image
        ? `<img src="${item.image}" alt="${item.name}" style="width:100%; height:100%; object-fit:cover;">`
        : `<i class="fa-solid ${getCategoryIcon(item.category)}" style="font-size: 3rem; color: ${item.color}"></i>`;

    const content = document.createElement('div');
    content.className = 'w-100 h-100';
    content.style.position = 'relative';
    content.dataset.itemId = item._id;
    content.innerHTML = `
        <div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; background: ${!item.image ? `linear-gradient(135deg, ${item.color}20, ${item.color}40)` : 'transparent'}">
            ${visual}
        </div>
        <div style="position:absolute; bottom:0; width:100%; background:rgba(0,0,0,0.7); padding:4px; font-size:0.75rem; text-align:center;">
            ${item.name}
        </div>
        <button class="icon-btn small" style="position:absolute; top:4px; right:4px; background:rgba(239, 68, 68, 0.9); color:white; border:none;" onclick="clearSlot(this.parentElement.parentElement, '${item.category}')">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;
    slot.appendChild(content);
}

window.clearSlot = (slot, category) => {
    slot.classList.remove('has-item');
    slot.innerHTML = `
        <i class="fa-solid ${getCategoryIcon(category)} slot-icon"></i>
        <span class="slot-label">${category.charAt(0).toUpperCase() + category.slice(1)}</span>
    `;
};

// Smart Suggestions Generator
function generateOutfit(occasion, weatherCond) {
    const outfit = {};

    const getBestItem = (category) => {
        let items = state.wardrobe.filter(i => i.category === category);
        if (items.length === 0) return null;

        // Weight matching occasion higher
        let matches = items.filter(i => i.occasion === occasion || i.occasion === 'any');
        if (matches.length > 0) items = matches;

        // Weight weather matching
        let wMatches = items.filter(i => i.weather === weatherCond || i.weather === 'any');
        if (wMatches.length > 0) items = wMatches;

        return items[Math.floor(Math.random() * items.length)];
    };

    outfit.top = getBestItem('top');
    outfit.bottom = getBestItem('bottom');
    outfit.shoes = getBestItem('shoes');

    if (weatherCond === 'cold' || weatherCond === 'rain' || weatherCond === 'mild') {
        outfit.outerwear = getBestItem('outerwear');
    }

    return outfit;
}

// Dashboard OOTD
document.getElementById('btn-generate-ootd').addEventListener('click', () => {
    const occasion = document.getElementById('dashboard-occasion').value;
    const weatherCond = state.weather.condition || 'mild';

    const outfit = generateOutfit(occasion, weatherCond);
    const display = document.getElementById('ootd-display');

    if (!outfit.top || !outfit.bottom) {
        display.innerHTML = `
            <div class="placeholder-state">
                <i class="fa-solid fa-triangle-exclamation placeholder-icon text-sub"></i>
                <p>Not enough items to build an outfit. Add more tops and bottoms!</p>
            </div>
        `;
        return;
    }

    display.innerHTML = `<div class="suggested-outfit-grid"></div>`;
    const grid = display.querySelector('.suggested-outfit-grid');

    Object.values(outfit).forEach(item => {
        if (item) {
            const visual = item.image
                ? `<img src="${item.image}" style="width:100%; height:100%; object-fit:cover; border-radius:12px;">`
                : `<i class="fa-solid ${getCategoryIcon(item.category)}" style="font-size: 2rem; color: ${item.color}"></i>`;

            grid.innerHTML += `
                <div class="text-center">
                    <div style="width:80px; height:80px; border-radius:12px; background:rgba(255,255,255,0.05); border:1px solid var(--glass-border); display:flex; align-items:center; justify-content:center; margin:0 auto 8px;">
                        ${visual}
                    </div>
                    <div class="text-sub" style="font-size:0.8rem; max-width:80px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${item.name}</div>
                </div>
            `;
        }
    });
});

// Planner Smart Create
document.getElementById('btn-smart-create').addEventListener('click', () => {
    const occasion = document.getElementById('planner-occasion').value;
    const weatherCond = document.getElementById('planner-weather').value;

    const outfit = generateOutfit(occasion, weatherCond);

    document.querySelectorAll('.canvas-slot').forEach(slot => {
        clearSlot(slot, slot.dataset.slot);
    });

    Object.keys(outfit).forEach(cat => {
        if (outfit[cat]) {
            const slot = document.querySelector(`.canvas-slot[data-slot="${cat}"]`);
            if (slot) fillSlot(slot, outfit[cat]);
        }
    });

    showToast('Smart outfit generated!');
});

// Save Outfit
document.getElementById('btn-save-outfit').addEventListener('click', async () => {
    const items = [];
    document.querySelectorAll('.canvas-slot.has-item > div').forEach(div => {
        if (div.dataset.itemId) items.push(div.dataset.itemId);
    });

    if (items.length < 2) {
        showToast('Please add at least 2 items to save an outfit.', 'error');
        return;
    }

    const btn = document.getElementById('btn-save-outfit');
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

    try {
        const res = await fetch(`${API_URL}/outfits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items })
        });

        if (res.ok) {
            const saved = await res.json();
            state.outfits.unshift(saved);
            updateDashboardStats();
            showToast('Outfit saved successfully!');
        } else {
            throw new Error('Save failed');
        }
    } catch (err) {
        // Fallback
        state.outfits.unshift({ _id: Date.now().toString(), items });
        updateDashboardStats();
        showToast('Outfit saved locally', 'success');
    } finally {
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Save Outfit';
    }
    async function loadStats() {
        const res = await fetch("http://127.0.0.1:5000/stats");
        const data = await res.json();

        console.log(data);
    }

    async function getSuggestion() {
        const res = await fetch("http://127.0.0.1:5000/suggest");
        const data = await res.json();

        console.log(data);
    }

    loadStats();
    getSuggestion();
});

