import { extractErrorMessage } from './drinkHelpers.js';

export function getSortParams(sortValue = 'name-asc') {
    switch (sortValue) {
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

export function buildEndpointUrl({ page, size, query, sortValue, pageSize }) {
    const { sortBy, direction } = getSortParams(sortValue);
    const params = new URLSearchParams({
        page: String(page),
        size: String(size ?? pageSize),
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

export async function fetchDrinksJson(url, options = {}) {
    const response = await fetch(url, options);
    if (response.status === 404) {
        return { notFound: true, status: 404, data: null };
    }
    if (!response.ok) {
        const message = await extractErrorMessage(
            response,
            'Could not fetch drink recipes. Please try again later.'
        );
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }
    return { notFound: false, status: response.status, data: await response.json() };
}
