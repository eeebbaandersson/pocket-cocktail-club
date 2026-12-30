import { slugifyDrinkName } from './drinkHelpers.js';

export const NAV_LIST_STORAGE_KEY = 'pcc_recipe_nav_list';
export const FILTER_STATE_STORAGE_KEY = 'pcc_filter_state';
export const SCROLL_STATE_STORAGE_KEY = 'pcc_scroll_y';

export function saveScrollPosition() {
    try {
        sessionStorage.setItem(SCROLL_STATE_STORAGE_KEY, String(window.scrollY));
    } catch {
        // Ignorera storage-fel
    }
}

export function clearSavedScrollPosition() {
    try {
        sessionStorage.removeItem(SCROLL_STATE_STORAGE_KEY);
    } catch {
        // Ignorera storage-fel
    }
}

export function consumeSavedScrollPosition() {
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

export function saveFilterState(payload) {
    try {
        sessionStorage.setItem(FILTER_STATE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignorera storage-fel
    }
}

export function restoreFilterState() {
    try {
        const raw = sessionStorage.getItem(FILTER_STATE_STORAGE_KEY);
        if (!raw) return null;

        const state = JSON.parse(raw);
        if (!state || typeof state !== 'object' || !state.activeQuery) return null;

        const loadedPage = state.activeQuery.type === 'random'
            ? 0
            : (Number.isInteger(state.loadedPage) && state.loadedPage >= 0 ? state.loadedPage : 0);

        return { state, loadedPage };
    } catch {
        return null;
    }
}

export function saveRecipeNavList(drinks) {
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
