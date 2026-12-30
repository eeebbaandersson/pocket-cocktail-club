const PAGE_SIZE = 20;
const NAV_LIST_STORAGE_KEY = 'pcc_recipe_nav_list';
const FILTER_STATE_STORAGE_KEY = 'pcc_filter_state';
const SCROLL_STATE_STORAGE_KEY = 'pcc_scroll_y';

if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
}

let currentDisplayedDrinks = [];
let currentResultsTitle = 'Recipes';
let currentPage = 0;
let totalElements = 0;
let hasNextPage = false;
let isLoadingPage = false;

let currentSelectedSpirit = null;
let currentSweetnessValue = null;
let currentSpiritForwardValue = null;
let resultOperation = 0;
let hasFilterError = false;

let matchCountTimer = null;
let matchCountAbortController = null;
let matchCountOperation = 0;

let activeQuery = {
    type: 'all', // 'all' | 'search' | 'ingredient' | 'ingredients' | 'category' | 'spirit' | 'spirit-forward' | 'combined' | 'random'
    value: null,
    names: null,
    spirit: null,
    sweetness: null,
    spiritForward: null
};

document.addEventListener('DOMContentLoaded', async () => {
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.querySelector('.search-submit-btn');
    const resetFilterButton = document.getElementById('resetFiltersBtn');
    const surpriseBtn = document.getElementById('randomBtn');
    const showResultButton = document.getElementById('showResultsButton');

    const spiritButtons = document.querySelectorAll('.spirit-btn');

    const slider = document.getElementById('sweetnessSlider');
    const sweetnessContainer = document.querySelector('.sweetness-container');
    const sweetnessValueEl = document.getElementById('sweetnessValue');

    const spiritForwardContainer = document.querySelector('.spirit-forward-container');
    const spiritForwardSlider = document.getElementById('spiritForwardSlider');
    const spiritForwardValueEl = document.getElementById('spiritForwardValue');

    const sortSelect = document.getElementById('sortSelect');
    const backToTopBtn = document.getElementById('backToTopBtn');
    const loadMoreBtn = ensureLoadMoreButton();

    syncShowMatchesDefaultState();

    const hasUrlCategory = Boolean(getCategoryFromUrl());
    const { restored: restoredFilterState, loadedPage: restoredLoadedPage } = !hasUrlCategory
        ? restoreFilterState() : { restored: false, loadedPage: 0 };
    const savedScrollY = !hasUrlCategory && restoredFilterState ? consumeSavedScrollPosition() : null;
    syncPanelControlsFromState();

    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') handleSearch();
        });
    }
    if (searchBtn) {
        searchBtn.addEventListener('click', handleSearch);
    }

    spiritButtons.forEach(button => {
        button.addEventListener('click', function () {
            const wasAlreadyActive = this.classList.contains('active');
            spiritButtons.forEach(btn => btn.classList.remove('active'));

            if (wasAlreadyActive) {
                currentSelectedSpirit = null;
            } else {
                this.classList.add('active');
                currentSelectedSpirit = this.innerText.trim().toLowerCase();
            }
            scheduleMatchCountUpdate();
        });
    });

    if (slider) {
        slider.addEventListener('input', function () {
            currentSweetnessValue = Number(this.value);
            if (sweetnessContainer) sweetnessContainer.dataset.active = 'true';
            if (sweetnessValueEl) sweetnessValueEl.textContent = currentSweetnessValue;
            scheduleMatchCountUpdate();
        });
    }

    if (spiritForwardSlider) {
        spiritForwardSlider.addEventListener('input', function () {
            currentSpiritForwardValue = Number(this.value);
            if (spiritForwardContainer) spiritForwardContainer.dataset.active = 'true';
            if (spiritForwardValueEl) spiritForwardValueEl.textContent = currentSpiritForwardValue;
            scheduleMatchCountUpdate();
        });
    }

    if (resetFilterButton) {
        resetFilterButton.addEventListener('click', handleResetFilter);
    }

    if (surpriseBtn) {
        surpriseBtn.addEventListener('click', handleRandomDrink);
    }

    if (showResultButton) {
        showResultButton.addEventListener('click', async () => {
            const spec = getPanelFilterSpec();
            if (!spec) return;

            setRandomErrorMessage(null);
            clearCategorySelection();
            activeQuery = spec;
            currentResultsTitle = buildFilterTitle();
            clearSavedScrollPosition();
            await fetchDrinksPage({ reset: true, page: 0, scroll: true });
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', async () => {
            if (hasFilterError) return;
            setRandomErrorMessage(null);
            if (activeQuery.type === 'random') {
                activeQuery = { type: 'all' };
                currentResultsTitle = 'Recipes';
            }
            clearSavedScrollPosition();
            await fetchDrinksPage({ reset: true, page: 0 });
        });
    }

    const categoryChips = document.querySelectorAll('.category-chip');
    categoryChips.forEach(chip => {
        chip.addEventListener('click', async function () {
            const selectedCategory = (this.dataset.category || this.textContent).trim();
            const wasActive = this.classList.contains('active');

            categoryChips.forEach(c => c.classList.remove('active'));

            if (wasActive) {
                activeQuery = { type: 'all' };
                currentResultsTitle = 'Recipes';
            } else {
                this.classList.add('active');
                activeQuery = { type: 'category', value: selectedCategory };
                currentResultsTitle = this.innerText.trim();
            }

            setRandomErrorMessage(null);
            clearSavedScrollPosition();
            await fetchDrinksPage({ reset: true, page: 0 });
        });
    });

    if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', async () => {
            if (!hasNextPage || isLoadingPage) return;
            await fetchDrinksPage({ reset: false, page: currentPage + 1 });
        });
    }

    if (backToTopBtn) {
        window.addEventListener('scroll', () => {
            backToTopBtn.classList.toggle('visible', window.scrollY > 600);
        });

        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const restoreResult = await restorePaginatedDrinks({
        targetPage: restoredFilterState ? restoredLoadedPage : 0,
        applyUrlCategory: true
    });

    if (restoreResult.ok) {
        if (savedScrollY !== null) {
            requestAnimationFrame(() => {
                window.scrollTo({ top: savedScrollY, left: 0, behavior: 'instant' });
            });
        } else if (restoredFilterState && activeQuery.type !== 'all') {
            scrollToResults();
        }
    }
});

/* --- SCROLL & FILTER STATE (SESSION STORAGE) --- */

function saveScrollPosition() {
    try {
        sessionStorage.setItem(SCROLL_STATE_STORAGE_KEY, String(window.scrollY));
    } catch {
        // Ignorera storage-fel
    }
}

function clearSavedScrollPosition() {
    try {
        sessionStorage.removeItem(SCROLL_STATE_STORAGE_KEY);
    } catch {
        // Ignorera storage-fel
    }
}

function consumeSavedScrollPosition() {
    try {
        const raw = sessionStorage.getItem(SCROLL_STATE_STORAGE_KEY);
        if (raw === null) return null;
        sessionStorage.removeItem(SCROLL_STATE_STORAGE_KEY);
        const y = Number(raw);
        return Number.isFinite(y) && y > 0 ? y : null;
    } catch {
        return null;
    }
}

function saveFilterState() {
    const sortSelect = document.getElementById('sortSelect');
    const searchInput = document.getElementById('searchInput');

    const state = {
        activeQuery,
        currentResultsTitle,
        sortValue: sortSelect ? sortSelect.value : 'name-asc',
        searchValue: searchInput ? searchInput.value : '',
        spirit: currentSelectedSpirit,
        sweetness: currentSweetnessValue,
        spiritForward: currentSpiritForwardValue,
        loadedPage: activeQuery.type === 'random' ? 0 : currentPage
    };

    try {
        sessionStorage.setItem(FILTER_STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
        // Ignorera storage-fel
    }
}

function restoreFilterState() {
    try {
        const raw = sessionStorage.getItem(FILTER_STATE_STORAGE_KEY);
        if (!raw) return { restored: false, loadedPage: 0 };

        const state = JSON.parse(raw);
        if (!state || typeof state !== 'object' || !state.activeQuery) {
            return { restored: false, loadedPage: 0 };
        }

        activeQuery = state.activeQuery;
        currentResultsTitle = state.currentResultsTitle || 'Recipes';
        currentSelectedSpirit = state.spirit ?? null;
        currentSweetnessValue = state.sweetness ?? null;
        currentSpiritForwardValue = state.spiritForward ?? null;

        const searchInput = document.getElementById('searchInput');
        if (searchInput && typeof state.searchValue === 'string') {
            searchInput.value = state.searchValue;
        }

        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect && state.sortValue) {
            sortSelect.value = state.sortValue;
        }

        const loadedPage = activeQuery.type === 'random'
            ? 0
            : (Number.isInteger(state.loadedPage) && state.loadedPage >= 0 ? state.loadedPage : 0);

        return { restored: true, loadedPage };
    } catch {
        return { restored: false, loadedPage: 0 };
    }
}

function syncPanelControlsFromState() {
    const spiritButtons = document.querySelectorAll('.spirit-btn');
    spiritButtons.forEach(button => {
        const label = button.innerText.trim().toLowerCase();
        button.classList.toggle('active', Boolean(currentSelectedSpirit && label === currentSelectedSpirit));
    });

    const slider = document.getElementById('sweetnessSlider');
    const sweetnessContainer = document.querySelector('.sweetness-container');
    const sweetnessValueEl = document.getElementById('sweetnessValue');
    if (currentSweetnessValue !== null) {
        if (slider) slider.value = currentSweetnessValue;
        if (sweetnessContainer) sweetnessContainer.dataset.active = 'true';
        if (sweetnessValueEl) sweetnessValueEl.textContent = currentSweetnessValue;
    }

    const spiritForwardContainer = document.querySelector('.spirit-forward-container');
    const spiritForwardSlider = document.getElementById('spiritForwardSlider');
    const spiritForwardValueEl = document.getElementById('spiritForwardValue');
    if (currentSpiritForwardValue !== null) {
        if (spiritForwardSlider) spiritForwardSlider.value = currentSpiritForwardValue;
        if (spiritForwardContainer) spiritForwardContainer.dataset.active = 'true';
        if (spiritForwardValueEl) spiritForwardValueEl.textContent = currentSpiritForwardValue;
    }

    if (activeQuery?.type === 'category' && activeQuery.value) {
        activateCategoryChip(activeQuery.value);
    }

    if (getPanelFilterSpec()) {
        scheduleMatchCountUpdate();
    }
}

/* --- API & PAGINERING --- */

function getSortParams() {
    const sortSelect = document.getElementById('sortSelect');
    const value = sortSelect ? sortSelect.value : 'name-asc';

    switch (value) {
        case 'name-desc':
            return { sortBy: 'name', direction: 'desc' };
        case 'sweetness-asc':
            return { sortBy: 'sweetnessScore', direction: 'asc' };
        case 'sweetness-desc':
            return { sortBy: 'sweetnessScore', direction: 'desc' };
        case 'spirit-forward-asc':
            return { sortBy: 'spiritForwardScore', direction: 'asc' };
        case 'spirit-forward-desc':
            return { sortBy: 'spiritForwardScore', direction: 'desc' };
        case 'name-asc':
        default:
            return { sortBy: 'name', direction: 'asc' };
    }
}

function getPanelFilterSpec() {
    const hasSpirit = Boolean(currentSelectedSpirit);
    const hasSweetness = currentSweetnessValue !== null;
    const hasSpiritForward = currentSpiritForwardValue !== null;
    const activeCount = [hasSpirit, hasSweetness, hasSpiritForward].filter(Boolean).length;

    if (activeCount === 0) return null;

    if (activeCount === 1 && hasSpirit) {
        return { type: 'spirit', spirit: currentSelectedSpirit };
    }

    if (activeCount === 1 && hasSpiritForward) {
        return { type: 'spirit-forward', spiritForward: currentSpiritForwardValue };
    }

    return {
        type: 'combined',
        spirit: currentSelectedSpirit,
        sweetness: currentSweetnessValue,
        spiritForward: currentSpiritForwardValue
    };
}

function toSafeImageUrl(url) {
    if (typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/)/i.test(trimmed)) {
        return trimmed;
    }
    return null;
}

function buildEndpointUrl(page, size = PAGE_SIZE, query = activeQuery) {
    const { sortBy, direction } = getSortParams();
    const params = new URLSearchParams({
        page: String(page),
        size: String(size),
        sortBy,
        direction
    });

    if (query.type === 'search' && query.value) {
        params.set('name', query.value);
        return `/api/drinks?${params.toString()}`;
    }

    if (query.type === 'ingredient' && query.value) {
        return `/api/drinks/ingredient/${encodeURIComponent(query.value)}?${params.toString()}`;
    }

    if (query.type === 'ingredients' && Array.isArray(query.names) && query.names.length > 0) {
        query.names.forEach(name => params.append('names', name));
        return `/api/drinks/search/ingredients?${params.toString()}`;
    }

    if (query.type === 'category' && query.value) {
        return `/api/drinks/category/${encodeURIComponent(query.value)}?${params.toString()}`;
    }

    if (query.type === 'spirit' && query.spirit) {
        return `/api/drinks/ingredient/${encodeURIComponent(query.spirit)}?${params.toString()}`;
    }

    if (query.type === 'spirit-forward' && query.spiritForward !== null) {
        params.set('spiritForwardScore', String(query.spiritForward));
        return `/api/drinks/spirit-forward?${params.toString()}`;
    }

    if (query.type === 'combined') {
        if (query.spirit) params.set('spirit', query.spirit);
        if (query.sweetness !== null && query.sweetness !== undefined) {
            params.set('sweetness', String(query.sweetness));
        }
        if (query.spiritForward !== null && query.spiritForward !== undefined) {
            params.set('spiritForwardScore', String(query.spiritForward));
        }
        return `/api/drinks/filter/combined?${params.toString()}`;
    }

    if (query.type === 'terms' && Array.isArray(query.terms) && query.terms.length > 0) {
        query.terms.forEach(term => params.append('terms', term));
        return `/api/drinks/search/terms?${params.toString()}`;
    }

    return `/api/drinks?${params.toString()}`;
}

async function restorePaginatedDrinks({ targetPage = 0, applyUrlCategory = false } = {}) {
    const operation = ++resultOperation;
    isLoadingPage = true;
    updateLoadMoreButton();

    let lastLoadedPage = 0;

    try {
        const first = await fetchDrinksPage({
            reset: true,
            page: 0,
            size: PAGE_SIZE,
            applyUrlCategory,
            operation,
            manageLoadingState: false
        });

        if (operation !== resultOperation) return { ok: false };
        if (!first.ok) return { ok: false };

        if (first.isRandom) {
            currentPage = 0;
            hasNextPage = false;
            return { ok: true };
        }

        lastLoadedPage = first.page;

        for (let page = 1; page <= targetPage; page++) {
            if (operation !== resultOperation) return { ok: false };
            if (!hasNextPage) break;

            const next = await fetchDrinksPage({
                reset: false,
                page,
                size: PAGE_SIZE,
                operation,
                manageLoadingState: false
            });

            if (operation !== resultOperation) return { ok: false };
            if (!next.ok) {
                hasFilterError = false;
                currentPage = lastLoadedPage;
                hasNextPage = currentDisplayedDrinks.length < totalElements;
                return { ok: true };
            }

            lastLoadedPage = next.page;
            if (next.pageItems.length === 0) break;
        }

        currentPage = lastLoadedPage;
        hasNextPage = currentDisplayedDrinks.length < totalElements;
        saveFilterState();
        return { ok: true };
    } finally {
        if (operation === resultOperation) {
            isLoadingPage = false;
            updateLoadMoreButton();
        }
    }
}

async function fetchDrinksPage({
                                   reset = true,
                                   page = 0,
                                   size = PAGE_SIZE,
                                   scroll = false,
                                   applyUrlCategory = false,
                                   operation = null,
                                   manageLoadingState = true
                               } = {}) {
    if (applyUrlCategory) {
        const urlCategory = getCategoryFromUrl();
        if (urlCategory) {
            activateCategoryChip(urlCategory);
            activeQuery = { type: 'category', value: urlCategory };
            currentResultsTitle = urlCategory;
            clearSavedScrollPosition();
            window.history.replaceState({}, '', 'index.html');
            scroll = true;
        }
    }

    const op = operation ?? ++resultOperation;
    if (manageLoadingState) {
        isLoadingPage = true;
        updateLoadMoreButton();
    }

    const grid = document.getElementById('drinkDisplay');
    try {
        setRandomErrorMessage(null);

        if (activeQuery.type === 'random') {
            const randomId = activeQuery.drinkId ?? activeQuery.value;
            if (randomId == null || String(randomId).trim() === '') {
                throw new Error('The previously selected random recipe could not be restored.');
            }

            const response = await fetch(`/api/drinks/${encodeURIComponent(randomId)}`);
            if (response.status === 404) {
                throw new Error('The previously selected random recipe is no longer available.');
            }
            if (!response.ok) {
                const message = await extractErrorMessage(
                    response,
                    'Could not restore the random recipe.'
                );
                throw new Error(message);
            }

            const drink = await response.json();
            if (op !== resultOperation) return { ok: false, isRandom: true };

            currentPage = 0;
            totalElements = 1;
            hasNextPage = false;
            currentDisplayedDrinks = [drink];
            currentResultsTitle = `Result: ${drink.name}`;
            hasFilterError = false;
            renderDrinkGrid(currentDisplayedDrinks, currentResultsTitle, { reset: true });
            saveFilterState();
            if (scroll) scrollToResults();
            return { ok: true, page: 0, pageItems: [drink], isRandom: true };
        }

        const url = buildEndpointUrl(page, size, activeQuery);
        const response = await fetch(url);
        if (!response.ok) {
            const message = await extractErrorMessage(
                response,
                'Could not fetch drink recipes. Please try again later.'
            );
            throw new Error(message);
        }

        const data = await response.json();
        if (op !== resultOperation) return { ok: false, isRandom: false };

        const pageItems = Array.isArray(data.content) ? data.content : [];
        totalElements = typeof data.totalElements === 'number' ? data.totalElements : pageItems.length;

        const appendFromIndex = reset ? 0 : currentDisplayedDrinks.length;
        currentDisplayedDrinks = reset
            ? [...pageItems]
            : [...currentDisplayedDrinks, ...pageItems];

        const resolvedPage = typeof data.page === 'number' ? data.page : page;
        currentPage = resolvedPage;
        hasNextPage = currentDisplayedDrinks.length < totalElements;

        hasFilterError = false;
        renderDrinkGrid(currentDisplayedDrinks, currentResultsTitle, { appendFromIndex, reset });
        saveFilterState();

        if (scroll) scrollToResults();
        return { ok: true, page: resolvedPage, pageItems, isRandom: false };
    } catch (error) {
        console.error('Error loading drinks:', error);
        if (op !== resultOperation) return { ok: false, isRandom: false };

        hasFilterError = true;
        hasNextPage = false;
        if (grid && reset) {
            grid.innerHTML = `<p class="error-msg">${escapeHtml(error.message || 'Could not fetch drink recipes.')}</p>`;
        }
        const resultsText = document.getElementById('resultsText');
        if (resultsText) {
            resultsText.textContent = reset ? 'Could not fetch recipes.' : resultsText.textContent;
        }
        return { ok: false, isRandom: false };
    } finally {
        if (manageLoadingState && op === resultOperation) {
            isLoadingPage = false;
            updateLoadMoreButton();
        }
    }
}

function cancelMatchCountUpdate() {
    clearTimeout(matchCountTimer);
    matchCountTimer = null;
    if (matchCountAbortController) {
        matchCountAbortController.abort();
        matchCountAbortController = null;
    }
}

function syncShowMatchesDefaultState() {
    cancelMatchCountUpdate();
    matchCountOperation++;
    const showResultButton = document.getElementById('showResultsButton');
    if (!showResultButton) return;

    showResultButton.innerText = 'Show Matches';
    showResultButton.disabled = true;
    showResultButton.style.opacity = '';
}

function scheduleMatchCountUpdate() {
    const showResultButton = document.getElementById('showResultsButton');
    if (!showResultButton) return;

    cancelMatchCountUpdate();

    const spec = getPanelFilterSpec();
    if (!spec) {
        syncShowMatchesDefaultState();
        return;
    }

    const operation = ++matchCountOperation;

    matchCountTimer = setTimeout(async () => {
        const controller = new AbortController();
        matchCountAbortController = controller;

        try {
            const url = buildEndpointUrl(0, 1, spec);
            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok) return;

            const data = await response.json();
            if (operation !== matchCountOperation) return;

            const count = typeof data.totalElements === 'number' ? data.totalElements : 0;
            if (count > 0) {
                showResultButton.innerText = `Show Matches (${count})`;
                showResultButton.disabled = false;
                showResultButton.style.opacity = '1';
            } else {
                showResultButton.innerText = 'Show Matches';
                showResultButton.disabled = true;
                showResultButton.style.opacity = '';
            }
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('Could not fetch match count:', error);
            }
        }
    }, 180);
}

/* --- SÖK & FILTERLOGIK --- */

async function handleSearch() {
    const searchInput = document.getElementById('searchInput');
    if (!searchInput) return;

    setRandomErrorMessage(null);
    clearCategorySelection();

    const terms = searchInput.value
        .split(',')
        .map(term => term.trim())
        .filter(Boolean);

    if (terms.length === 0) {
        activeQuery = { type: 'all' };
        currentResultsTitle = 'Recipes';
    } else {
        activeQuery = {
            type: 'terms',
            terms: [...new Set(terms.map(term => term.toLowerCase()))]
        };
        currentResultsTitle = `Result for "${terms.join(', ')}"`;
    }

    clearSavedScrollPosition();
    await fetchDrinksPage({ reset: true, page: 0, scroll: true });
}

async function handleResetFilter() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    setRandomErrorMessage(null);
    document.querySelectorAll('.spirit-btn').forEach(btn => btn.classList.remove('active'));
    currentSelectedSpirit = null;

    clearCategorySelection();

    const slider = document.getElementById('sweetnessSlider');
    const sweetnessValueEl = document.getElementById('sweetnessValue');
    const sweetnessContainer = document.querySelector('.sweetness-container');

    const spiritForwardContainer = document.querySelector('.spirit-forward-container');
    const spiritForwardSlider = document.getElementById('spiritForwardSlider');
    const spiritForwardValueEl = document.getElementById('spiritForwardValue');

    currentSweetnessValue = null;
    if (slider) slider.value = 0;
    if (sweetnessValueEl) sweetnessValueEl.textContent = '-';
    if (sweetnessContainer) sweetnessContainer.dataset.active = 'false';

    currentSpiritForwardValue = null;
    if (spiritForwardContainer) spiritForwardContainer.dataset.active = 'false';
    if (spiritForwardSlider) spiritForwardSlider.value = 3;
    if (spiritForwardValueEl) spiritForwardValueEl.textContent = '–';

    activeQuery = { type: 'all' };
    currentResultsTitle = 'Recipes';
    syncShowMatchesDefaultState();
    clearSavedScrollPosition();
    await fetchDrinksPage({ reset: true, page: 0 });
}

async function handleRandomDrink() {
    const operation = ++resultOperation;
    isLoadingPage = true;
    updateLoadMoreButton();

    try {
        const res = await fetch('/api/drinks/random');
        if (!res.ok) {
            const message = await extractErrorMessage(res, 'Could not fetch random drink.');
            throw new Error(message);
        }
        const randomDrink = await res.json();
        if (operation !== resultOperation) return;

        setRandomErrorMessage(null);
        clearCategorySelection();
        currentPage = 0;
        hasNextPage = false;
        currentDisplayedDrinks = [randomDrink];
        totalElements = 1;
        hasFilterError = false;

        activeQuery = {
            type: 'random',
            drinkId: randomDrink?.id ?? null
        };
        currentResultsTitle = `Result: ${randomDrink.name}`;

        clearSavedScrollPosition();
        renderDrinkGrid(currentDisplayedDrinks, currentResultsTitle, { reset: true });
        saveFilterState();
        scrollToResults();
    } catch (err) {
        console.error(err);
        if (operation !== resultOperation) return;
        setRandomErrorMessage(err?.message || 'Could not fetch random drink.');
    } finally {
        if (operation === resultOperation) {
            isLoadingPage = false;
            updateLoadMoreButton();
        }
    }
}

/* --- PRESENTATION & RENDERING --- */

function setRandomErrorMessage(message) {
    const grid = document.getElementById('drinkDisplay');
    if (!grid || !grid.parentElement) return;

    let errorEl = document.getElementById('randomErrorMsg');
    if (!message) {
        if (errorEl) errorEl.remove();
        return;
    }

    if (!errorEl) {
        errorEl = document.createElement('p');
        errorEl.id = 'randomErrorMsg';
        errorEl.className = 'error-msg random-error-msg';
        errorEl.setAttribute('role', 'status');
        grid.parentElement.insertBefore(errorEl, grid);
    }

    errorEl.textContent = message;
}

function clearCategorySelection() {
    document.querySelectorAll('.category-chip.active')
        .forEach(chip => chip.classList.remove('active'));
}

function buildFilterTitle() {
    const parts = [];
    if (currentSelectedSpirit) parts.push(currentSelectedSpirit.toUpperCase());
    if (currentSweetnessValue !== null) parts.push(`Sweetness ${currentSweetnessValue}`);
    if (currentSpiritForwardValue !== null) parts.push(`Spirit Forward ${currentSpiritForwardValue}`);
    return parts.length > 0 ? parts.join(' • ') : 'Recipes';
}

function renderDrinkGrid(drinks, title, { reset = true, appendFromIndex = 0 } = {}) {
    const grid = document.getElementById('drinkDisplay');
    const resultsText = document.getElementById('resultsText');
    if (!grid) return;

    if (resultsText) {
        resultsText.textContent = totalElements > drinks.length
            ? `${title} (${drinks.length} of ${totalElements})`
            : `${title} (${totalElements})`;
    }

    if (reset) {
        grid.innerHTML = '';
    }

    if (drinks.length === 0) {
        grid.innerHTML = '<p class="no-results">No recipes found for your search.</p>';
        return;
    }

    const itemsToRender = reset ? drinks : drinks.slice(appendFromIndex);
    itemsToRender.forEach(drink => {
        const card = document.createElement('article');
        card.className = 'recipe-card';

        const categoriesHtml = drink.categories && drink.categories.length > 0
            ? drink.categories.map(cat => `<span class="category-badge">${escapeHtml(cat)}</span>`).join('')
            : `<span class="category-badge" style="visibility: hidden;">&nbsp;</span>`;

        const sortedIngredients = getSortedIngredients(drink.ingredients);
        const ingredientsFormatted = sortedIngredients.length > 0
            ? sortedIngredients.map(ing => ing.name).join(' \u2011 ')
            : '';

        const safeImageUrl = toSafeImageUrl(drink.imageUrl);

        card.innerHTML = `
            <div class="card-media ${safeImageUrl ? '' : 'is-fallback'}">
                ${safeImageUrl ? `
                    <img
                        src="${escapeHtml(safeImageUrl)}"
                        alt="${escapeHtml(drink.name)}"
                        class="card-img"
                        loading="lazy"
                        onerror="this.closest('.card-media').classList.add('is-fallback'); this.remove();"
                    />
                ` : ''}
                <span class="card-media-placeholder" aria-hidden="true">IMG</span>
            </div>
            <div class="card-content">
                <div class="card-top">
                    <div class="category-placeholder" style="display: flex; gap: 6px; flex-wrap: wrap;">
                        ${categoriesHtml}
                    </div>
                    <h3>${escapeHtml(drink.name)}</h3>
                </div>
                <p class="card-ingredients">${escapeHtml(ingredientsFormatted)}</p>
                <div class="tag-row card-scores">
                    <span class="sweetness-score">Sweetness: ${drink.sweetnessScore}</span>
                    <span class="spirit-forward-score">Spirit forward: ${drink.spiritForwardScore}</span>
                </div>
            </div>
        `;

        card.addEventListener('click', () => {
            if (isLoadingPage) return;

            saveFilterState();
            saveRecipeNavList(currentDisplayedDrinks);
            saveScrollPosition();

            if (drink?.id != null) {
                window.location.href = `recipeDetail.html?id=${encodeURIComponent(drink.id)}`;
                return;
            }

            if (drink?.name) {
                window.location.href = `recipeDetail.html?name=${encodeURIComponent(drink.name)}`;
            }
        });

        grid.append(card);
    });
}

function ensureLoadMoreButton() {
    let btn = document.getElementById('loadMoreBtn');
    if (btn) return btn;

    const grid = document.getElementById('drinkDisplay');
    if (!grid || !grid.parentElement) return null;

    btn = document.createElement('button');
    btn.id = 'loadMoreBtn';
    btn.type = 'button';
    btn.className = 'load-more-btn';
    btn.textContent = 'Discover more';
    btn.style.display = 'none';
    grid.parentElement.appendChild(btn);
    return btn;
}

function updateLoadMoreButton() {
    const btn = document.getElementById('loadMoreBtn');
    if (!btn) return;

    btn.style.display = hasNextPage ? '' : 'none';
    btn.disabled = isLoadingPage || !hasNextPage;
    btn.textContent = isLoadingPage ? 'Loading...' : 'Discover more';
}

function getCategoryFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const categoryParam = params.get('category');
    return categoryParam ? categoryParam.trim() : null;
}

function activateCategoryChip(categoryName) {
    const target = categoryName.toLowerCase();
    document.querySelectorAll('.category-chip').forEach(chip => {
        const chipValue = (chip.dataset.category || chip.textContent).trim().toLowerCase();
        chip.classList.toggle('active', chipValue === target);
    });
}

/* --- HELPERS --- */

function slugifyDrinkName(name) {
    if (typeof name !== 'string') return '';
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function saveRecipeNavList(drinks) {
    const items = drinks
        .filter(d => d && (d.id != null || d.name))
        .map(d => ({
            id: d.id ?? null,
            name: d.name ?? '',
            slug: slugifyDrinkName(d.name)
        }));
    try {
        sessionStorage.setItem(NAV_LIST_STORAGE_KEY, JSON.stringify(items));
    } catch {
        // Continue to the recipe if storage is unavailable.
    }
}

function getIngredientSortRank(ing) {
    const name = (ing?.name || '').toLowerCase().trim();
    const qty = Number(ing?.quantity) || 0;
    const isAlcoholic = Boolean(
        ing?.isAlcoholic ?? ing?.is_alcoholic ?? ing?.alcoholic
    );

    if (name.includes('bitter') || name.includes('blossom water')) return 6;

    if (
        name.includes('soda') ||
        name.includes('ginger beer') ||
        name.includes('ginger ale') ||
        name.includes('cola')
    ) {
        return 5;
    }

    if (
        name.includes('egg') ||
        name.includes('cream') ||
        name.includes('mint') ||
        name.includes('basil') ||
        name.includes('cucumber')
    ) {
        return 4;
    }

    if (name.includes('juice') || name.includes('syrup')) return 3;

    const isBaseSpirit =
        /\bgin\b/.test(name) ||
        name.includes('rum') ||
        name.includes('tequila') ||
        name.includes('vodka') ||
        name.includes('bourbon') ||
        name.includes('whiskey') ||
        name.includes('whisky') ||
        name.includes('liqueur 43') ||
        name.includes('amaretto') ||
        name.includes('limoncello');

    if (isBaseSpirit && qty >= 25) return 1;

    if (isAlcoholic || isBaseSpirit) return 2;

    return 4;
}

function getSortedIngredients(ingredients) {
    if (!Array.isArray(ingredients)) return [];
    return [...ingredients].sort((a, b) => {
        const rankDiff = getIngredientSortRank(a) - getIngredientSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        return (Number(b?.quantity) || 0) - (Number(a?.quantity) || 0);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

async function extractErrorMessage(response, fallbackMessage) {
    try {
        const errorBody = await response.json();
        if (errorBody && typeof errorBody.message === 'string' && errorBody.message.trim()) {
            return errorBody.message;
        }
    } catch {
        // Ignorera ogiltig JSON
    }
    return fallbackMessage;
}

function scrollToResults() {
    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
        mainContent.scrollIntoView({ behavior: 'smooth' });
    }
}
