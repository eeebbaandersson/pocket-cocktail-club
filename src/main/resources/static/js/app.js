import { escapeHtml, extractErrorMessage } from './drinkHelpers.js';
import {
    saveScrollPosition,
    clearSavedScrollPosition,
    consumeSavedScrollPosition,
    saveFilterState,
    restoreFilterState,
    saveRecipeNavList
} from './storageState.js';
import { buildEndpointUrl, fetchDrinksJson } from './drinkApi.js';
import {
    renderDrinkGrid,
    setRandomErrorMessage,
    ensureLoadMoreButton,
    updateLoadMoreButton,
    scrollToResults
} from './drinkGrid.js';

const PAGE_SIZE = 20;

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

function syncLoadMoreButton() {
    updateLoadMoreButton({ hasNextPage, isLoadingPage });
}

function getCurrentSortValue() {
    const sortSelect = document.getElementById('sortSelect');
    return sortSelect ? sortSelect.value : 'name-asc';
}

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
    const restored = !hasUrlCategory ? restoreFilterState() : null;
    const restoredFilterState = Boolean(restored);
    const restoredLoadedPage = restored ? restored.loadedPage : 0;

    if (restored) {
        applyRestoredFilterState(restored.state);
    }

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

/* --- FILTER STATE ADAPTER --- */

function buildFilterStatePayload() {
    const searchInput = document.getElementById('searchInput');

    return {
        activeQuery,
        currentResultsTitle,
        sortValue: getCurrentSortValue(),
        searchValue: searchInput ? searchInput.value : '',
        spirit: currentSelectedSpirit,
        sweetness: currentSweetnessValue,
        spiritForward: currentSpiritForwardValue,
        loadedPage: activeQuery.type === 'random' ? 0 : currentPage
    };
}

function persistFilterState() {
    saveFilterState(buildFilterStatePayload());
}

function applyRestoredFilterState(state) {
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

/* --- PAGINERING & DATAHÄMTNING --- */

function renderCurrentGrid({ reset = true, appendFromIndex = 0 } = {}) {
    renderDrinkGrid(currentDisplayedDrinks, currentResultsTitle, {
        reset,
        appendFromIndex,
        totalElements,
        onCardClick: handleCardClick
    });
}

function handleCardClick(drink) {
    if (isLoadingPage) return;

    persistFilterState();
    saveRecipeNavList(currentDisplayedDrinks);
    saveScrollPosition();

    if (drink?.id != null) {
        window.location.href = `recipeDetail.html?id=${encodeURIComponent(drink.id)}`;
        return;
    }

    if (drink?.name) {
        window.location.href = `recipeDetail.html?name=${encodeURIComponent(drink.name)}`;
    }
}

async function restorePaginatedDrinks({ targetPage = 0, applyUrlCategory = false } = {}) {
    const operation = ++resultOperation;
    isLoadingPage = true;
    syncLoadMoreButton();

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
        persistFilterState();
        return { ok: true };
    } finally {
        if (operation === resultOperation) {
            isLoadingPage = false;
            syncLoadMoreButton();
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
        syncLoadMoreButton();
    }

    const grid = document.getElementById('drinkDisplay');
    try {
        setRandomErrorMessage(null);

        if (activeQuery.type === 'random') {
            const randomId = activeQuery.drinkId ?? activeQuery.value;
            if (randomId == null || String(randomId).trim() === '') {
                throw new Error('The previously selected random recipe could not be restored.');
            }

            const { notFound, data: drink } = await fetchDrinksJson(
                `/api/drinks/${encodeURIComponent(randomId)}`
            );
            if (notFound) {
                throw new Error('The previously selected random recipe is no longer available.');
            }
            if (op !== resultOperation) return { ok: false, isRandom: true };

            currentPage = 0;
            totalElements = 1;
            hasNextPage = false;
            currentDisplayedDrinks = [drink];
            currentResultsTitle = `Result: ${drink.name}`;
            hasFilterError = false;
            renderCurrentGrid({ reset: true });
            persistFilterState();
            if (scroll) scrollToResults();
            return { ok: true, page: 0, pageItems: [drink], isRandom: true };
        }

        const url = buildEndpointUrl({
            page,
            size,
            query: activeQuery,
            sortValue: getCurrentSortValue(),
            pageSize: PAGE_SIZE
        });
        const { data } = await fetchDrinksJson(url);
        if (op !== resultOperation) return { ok: false, isRandom: false };

        const pageItems = Array.isArray(data?.content) ? data.content : [];
        totalElements = typeof data?.totalElements === 'number' ? data.totalElements : pageItems.length;

        const appendFromIndex = reset ? 0 : currentDisplayedDrinks.length;
        currentDisplayedDrinks = reset
            ? [...pageItems]
            : [...currentDisplayedDrinks, ...pageItems];

        const resolvedPage = typeof data?.page === 'number' ? data.page : page;
        currentPage = resolvedPage;
        hasNextPage = currentDisplayedDrinks.length < totalElements;

        hasFilterError = false;
        renderCurrentGrid({ reset, appendFromIndex });
        persistFilterState();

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
            syncLoadMoreButton();
        }
    }
}

/* --- MATCH COUNT --- */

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
            const url = buildEndpointUrl({
                page: 0,
                size: 1,
                query: spec,
                sortValue: getCurrentSortValue(),
                pageSize: PAGE_SIZE
            });
            const { notFound, data } = await fetchDrinksJson(url, { signal: controller.signal });
            if (notFound || operation !== matchCountOperation) return;

            const count = typeof data?.totalElements === 'number' ? data.totalElements : 0;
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
    syncLoadMoreButton();

    try {
        const response = await fetch('/api/drinks/random');
        if (!response.ok) {
            const message = await extractErrorMessage(response, 'Could not fetch random drink.');
            throw new Error(message);
        }
        const randomDrink = await response.json();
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
        renderCurrentGrid({ reset: true });
        persistFilterState();
        scrollToResults();
    } catch (err) {
        console.error(err);
        if (operation !== resultOperation) return;
        setRandomErrorMessage(err?.message || 'Could not fetch random drink.');
    } finally {
        if (operation === resultOperation) {
            isLoadingPage = false;
            syncLoadMoreButton();
        }
    }
}

/* --- KATEGORIER --- */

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
