import { toSafeImageUrl, getSortedIngredients, escapeHtml } from './drinkHelpers.js';

export function setRandomErrorMessage(message) {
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

export function ensureLoadMoreButton() {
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

export function updateLoadMoreButton({ hasNextPage, isLoadingPage }) {
    const btn = document.getElementById('loadMoreBtn');
    if (!btn) return;

    btn.style.display = hasNextPage ? '' : 'none';
    btn.disabled = isLoadingPage || !hasNextPage;
    btn.textContent = isLoadingPage ? 'Loading...' : 'Discover more';
}

export function scrollToResults() {
    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
        mainContent.scrollIntoView({ behavior: 'smooth' });
    }
}

export function renderDrinkGrid(
    drinks,
    title,
    { reset = true, appendFromIndex = 0, totalElements = 0, onCardClick } = {}
) {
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

        card.addEventListener('click', () => onCardClick?.(drink));
        grid.append(card);
    });
}
