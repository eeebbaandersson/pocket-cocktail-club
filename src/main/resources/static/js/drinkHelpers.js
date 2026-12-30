export function toSafeImageUrl(url) {
    if (typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/)/i.test(trimmed)) {
        return trimmed;
    }
    return null;
}

export function slugifyDrinkName(name) {
    if (typeof name !== 'string') return '';
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function getIngredientSortRank(ing) {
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

export function getSortedIngredients(ingredients) {
    if (!Array.isArray(ingredients)) return [];
    return [...ingredients].sort((a, b) => {
        const rankDiff = getIngredientSortRank(a) - getIngredientSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        return (Number(b?.quantity) || 0) - (Number(a?.quantity) || 0);
    });
}

export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

export async function extractErrorMessage(response, fallbackMessage) {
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
