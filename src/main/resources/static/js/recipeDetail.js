import {
    toSafeImageUrl,
    getSortedIngredients,
    escapeHtml,
    extractErrorMessage,
    slugifyDrinkName
} from './drinkHelpers.js';
import { NAV_LIST_STORAGE_KEY } from './storageState.js';

let currentMultiplier = 1;
let currentDrinkData = null;
let activeRecipeKeydownHandler = null;

document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const rawId = params.get('id')?.trim() || '';
    const rawName = params.get('name')?.trim() || '';
    const rawSlug = params.get('drink')?.trim() || '';
    const content = document.getElementById('recipeContent');

    const labelForError = rawName || rawSlug || rawId;

    if (rawId && !/^\d+$/.test(rawId)) {
        renderNotFound(content, rawId);
        return;
    }

    if (!rawId && !rawName && !rawSlug) {
        if (content) content.innerHTML = '<p class="error-msg">No recipe specified.</p>';
        return;
    }

    try {
        const drink = await loadDrink({ rawId, rawName, rawSlug });

        if (!drink) {
            renderNotFound(content, labelForError);
            return;
        }

        const drinkSlug = slugifyDrinkName(drink?.name);
        if (drinkSlug && params.get('drink') !== drinkSlug) {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.set('drink', drinkSlug);
            window.history.replaceState(
                {},
                '',
                `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`
            );
        }

        currentMultiplier = 1;
        currentDrinkData = {
            ...drink,
            ingredients: getSortedIngredients(drink?.ingredients)
        };
        renderFullRecipe(currentDrinkData);
        setupRecipeNavigation(currentDrinkData);
        renderRelatedPlaceholders();
        await loadRelatedRecipes(currentDrinkData?.id);
    } catch (error) {
        console.error('Error loading recipe detail:', error);
        if (content) {
            const safeMessage = escapeHtml(error.message || 'Could not load recipe.');
            content.innerHTML = `<p class="error-msg">${safeMessage}</p>`;
        }
    }
});

async function loadDrink({ rawId, rawName, rawSlug }) {
    if (rawId) {
        const response = await fetch(`/api/drinks/${encodeURIComponent(rawId)}`);
        if (response.status === 404) return null;
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Could not load recipe. Please try again later.'));
        }
        return response.json();
    }

    if (rawName) {
        const response = await fetch(`/api/drinks/by-name?name=${encodeURIComponent(rawName)}`);
        if (response.status === 404) return null;
        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Could not load recipe. Please try again later.'));
        }
        return response.json();
    }

    const normalizedSlug = slugifyDrinkName(rawSlug) || rawSlug.toLowerCase();
    const approxName = rawSlug.replace(/-/g, ' ');

    const exactResponse = await fetch(`/api/drinks/by-name?name=${encodeURIComponent(approxName)}`);
    if (exactResponse.ok) {
        return exactResponse.json();
    }
    if (exactResponse.status !== 404) {
        throw new Error(await extractErrorMessage(exactResponse, 'Could not load recipe. Please try again later.'));
    }

    const searchQuery = approxName.replace(/\bs\b/g, '').replace(/\s+/g, ' ').trim() || approxName;
    const searchResponse = await fetch(
        `/api/drinks?name=${encodeURIComponent(searchQuery)}&page=0&size=20`
    );

    if (!searchResponse.ok) {
        throw new Error(await extractErrorMessage(
            searchResponse,
            'Could not load recipe. Please try again later.'
        ));
    }

    const pageData = await searchResponse.json();
    const candidates = Array.isArray(pageData?.content) ? pageData.content : [];
    const slugMatch = candidates.find(d => slugifyDrinkName(d?.name) === normalizedSlug);
    if (slugMatch) {
        return slugMatch;
    }

    const firstToken = normalizedSlug.split('-')[0];
    if (firstToken && firstToken !== searchQuery) {
        const broadResponse = await fetch(
            `/api/drinks?name=${encodeURIComponent(firstToken)}&page=0&size=50`
        );
        if (!broadResponse.ok) {
            throw new Error(await extractErrorMessage(
                broadResponse,
                'Could not load recipe. Please try again later.'
            ));
        }

        const broadData = await broadResponse.json();
        const broadCandidates = Array.isArray(broadData?.content) ? broadData.content : [];
        return broadCandidates.find(d => slugifyDrinkName(d?.name) === normalizedSlug) || null;
    }

    return null;
}

async function loadRelatedRecipes(drinkId, limit = 4) {
    const section = document.getElementById('relatedRecipesSection');
    const grid = document.getElementById('relatedDrinksGrid');
    if (!section || !grid) return;

    if (drinkId == null) {
        section.style.display = 'none';
        return;
    }

    try {
        const response = await fetch(
            `/api/drinks/${encodeURIComponent(drinkId)}/related?limit=${encodeURIComponent(limit)}`
        );

        if (response.status === 404) {
            section.style.display = 'none';
            return;
        }

        if (!response.ok) {
            throw new Error(await extractErrorMessage(response, 'Could not load related recipes.'));
        }

        const data = await response.json();
        const related = Array.isArray(data)
            ? data.filter(item => item && String(item.id) !== String(drinkId)).slice(0, limit)
            : [];

        if (related.length === 0) {
            section.style.display = 'none';
            return;
        }

        renderRelatedDrinks(related);
        section.style.display = '';
    } catch (error) {
        console.error('Error loading related recipes:', error);
        section.style.display = 'none';
    }
}

function renderRelatedDrinks(drinks) {
    const grid = document.getElementById('relatedDrinksGrid');
    if (!grid) return;

    grid.innerHTML = drinks.map(drink => {
        const id = drink?.id;
        const name = drink?.name || '';
        const categories = Array.isArray(drink?.categories) ? drink.categories : [];
        const sortedIngredients = getSortedIngredients(drink?.ingredients);
        const ingredientSummary = sortedIngredients
            .map(ing => ing?.name)
            .filter(Boolean)
            .slice(0, 4)
            .join(' - ');
        const safeImageUrl = toSafeImageUrl(drink?.imageUrl);
        const sweetness = drink?.sweetnessScore ?? '';
        const spiritForward = drink?.spiritForwardScore ?? '';

        return `
            <article
                class="recipe-card related-recipe-card"
                tabindex="0"
                role="link"
                data-drink-id="${escapeHtml(id ?? '')}"
                data-drink-name="${escapeHtml(name)}"
            >
                <div class="card-media ${safeImageUrl ? '' : 'is-fallback'}">
                    ${safeImageUrl ? `
                        <img
                            src="${escapeHtml(safeImageUrl)}"
                            alt="${escapeHtml(name)}"
                            class="card-img"
                            onerror="this.closest('.card-media').classList.add('is-fallback'); this.remove();"
                        />
                    ` : ''}
                    <span class="card-media-placeholder" aria-hidden="true">IMG</span>
                </div>
                <div class="card-content">
                    <div class="card-top">
                        <div class="category-placeholder" style="display: flex; gap: 6px; flex-wrap: wrap;">
                            ${categories.map(cat => `
                                <span class="category-badge">${escapeHtml(cat)}</span>
                            `).join('')}
                        </div>
                        <h3>${escapeHtml(name)}</h3>
                    </div>
                    <p class="card-ingredients">${escapeHtml(ingredientSummary)}</p>
                    <div class="tag-row card-scores">
                        <span class="sweetness-score">Sweetness: ${escapeHtml(sweetness)}</span>
                        <span class="spirit-forward-score">Spirit Forward: ${escapeHtml(spiritForward)}</span>
                    </div>
                </div>
            </article>
        `;
    }).join('');

    grid.querySelectorAll('.related-recipe-card').forEach(card => {
        const go = () => {
            const targetId = card.dataset.drinkId;
            const targetName = card.dataset.drinkName;
            if (targetId) {
                window.location.href = `recipeDetail.html?id=${encodeURIComponent(targetId)}`;
            } else if (targetName) {
                window.location.href = `recipeDetail.html?name=${encodeURIComponent(targetName)}`;
            }
        };

        card.addEventListener('click', go);
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                go();
            }
        });
    });
}

function getRecipeNavList() {
    try {
        const raw = sessionStorage.getItem(NAV_LIST_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function getCurrentNavIndex(list, drink) {
    if (!drink || list.length === 0) return -1;
    if (drink.id != null) {
        const byId = list.findIndex(item => item.id != null && String(item.id) === String(drink.id));
        if (byId !== -1) return byId;
    }
    const slug = slugifyDrinkName(drink.name);
    return list.findIndex(item => item.slug === slug);
}

function navigateToRecipe(item) {
    if (!item) return;
    if (item.id != null) {
        window.location.href = `recipeDetail.html?id=${encodeURIComponent(item.id)}`;
    } else if (item.name) {
        window.location.href = `recipeDetail.html?name=${encodeURIComponent(item.name)}`;
    }
}

function setupRecipeNavigation(currentDrink) {
    const prevBtn = document.getElementById('prevRecipeBtn');
    const nextBtn = document.getElementById('nextRecipeBtn');
    if (!prevBtn || !nextBtn) return;

    if (activeRecipeKeydownHandler) {
        document.removeEventListener('keydown', activeRecipeKeydownHandler);
        activeRecipeKeydownHandler = null;
    }

    const list = getRecipeNavList();
    const index = getCurrentNavIndex(list, currentDrink);

    if (index === -1 || list.length <= 1) {
        prevBtn.style.display = 'none';
        nextBtn.style.display = 'none';
        return;
    }

    const prevItem = index > 0 ? list[index - 1] : null;
    const nextItem = index < list.length - 1 ? list[index + 1] : null;

    prevBtn.style.display = '';
    nextBtn.style.display = '';
    prevBtn.disabled = !prevItem;
    nextBtn.disabled = !nextItem;

    prevBtn.onclick = () => navigateToRecipe(prevItem);
    nextBtn.onclick = () => navigateToRecipe(nextItem);

    activeRecipeKeydownHandler = (e) => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        if (e.key === 'ArrowLeft' && prevItem) navigateToRecipe(prevItem);
        if (e.key === 'ArrowRight' && nextItem) navigateToRecipe(nextItem);
    };
    document.addEventListener('keydown', activeRecipeKeydownHandler);
}

function renderNotFound(content, identifier) {
    if (content) {
        content.innerHTML = `<p class="error-msg">Recipe "${escapeHtml(identifier)}" was not found.</p>`;
    }
}

function changeServings(amount) {
    currentMultiplier += amount;
    if (currentMultiplier < 1) currentMultiplier = 1;
    if (currentMultiplier > 20) currentMultiplier = 20;

    const counterText = document.getElementById('drinkCountText');
    if (counterText) {
        counterText.textContent = `${currentMultiplier} ${currentMultiplier === 1 ? 'Drink' : 'Drinks'}`;
    }

    const decreaseBtn = document.getElementById('decreaseBtn');
    if (decreaseBtn) {
        decreaseBtn.disabled = currentMultiplier === 1;
    }

    updateIngredientQuantities();
}

function updateIngredientQuantities() {
    if (!currentDrinkData) return;

    const ingredientItems = document.querySelectorAll('.ingredient-measure');

    currentDrinkData.ingredients.forEach((ing, index) => {
        const measureSpan = ingredientItems[index];
        if (!measureSpan) return;

        if (ing.quantity != null) {
            const calculatedQty = ing.quantity * currentMultiplier;
            const formattedQty = Number.isInteger(calculatedQty) ? calculatedQty : calculatedQty.toFixed(1);
            measureSpan.textContent = `${formattedQty} ${ing.unit ?? ''}`.trim();
        } else {
            measureSpan.textContent = ing.unit ?? '';
        }
    });
}

function renderFullRecipe(drink) {
    const content = document.getElementById('recipeContent');
    if (!content || !drink) return;

    const drinkName = drink.name || '';
    if (drinkName) {
        document.title = `${drinkName} - Pocket Cocktail Club`;
    }

    const hasCategory = Array.isArray(drink.categories) && drink.categories.length > 0;
    const ingredients = Array.isArray(drink.ingredients) ? drink.ingredients : [];

    const instructionSteps = (drink.instructions || '')
        .split('.')
        .map(step => step.trim())
        .filter(step => step.length > 0);

    const words = drinkName.split(' ').filter(Boolean);
    const formattedTitle = words.length > 2
        ? `${escapeHtml(words[0])} ${escapeHtml(words[1])}<br>${words.slice(2).map(escapeHtml).join(' ')}`
        : escapeHtml(drinkName);

    const safeImageUrl = toSafeImageUrl(drink.imageUrl);

    content.innerHTML = `
<div class="recipe-hero-media ${safeImageUrl ? '' : 'is-fallback'}">
        ${safeImageUrl ? `
            <img
                src="${escapeHtml(safeImageUrl)}"
                alt="${escapeHtml(drinkName)}"
                class="recipe-hero-img"
                onerror="this.closest('.recipe-hero-media').classList.add('is-fallback'); this.remove();"
            />
        ` : ''}
        <span class="recipe-hero-placeholder" aria-hidden="true">IMG</span>

        <button type="button" id="prevRecipeBtn" class="recipe-nav-btn recipe-nav-btn--prev" aria-label="Previous recipe" style="display: none;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
        </button>

        <button type="button" id="nextRecipeBtn" class="recipe-nav-btn recipe-nav-btn--next" aria-label="Next recipe" style="display: none;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
        </button>
    </div>

    <div class="recipe-header">
     <div class="recipe-title-section">
            <div class="category-wrapper">
                ${hasCategory ? drink.categories.map(cat => `
                        <a href="index.html?category=${encodeURIComponent(cat)}" class="category-link">${escapeHtml(cat)}</a>
                      `).join('')
        : ''
    }
            </div>

            <h2 class="recipe-title">${formattedTitle}</h2>

            <div class="sweetness-wrapper">
                <span class="sweetness-pill">Sweetness: ${escapeHtml(drink.sweetnessScore ?? '')}</span>
                <span class="spirit-forward-pill">Spirit Forward: ${escapeHtml(drink.spiritForwardScore ?? '')}</span>
            </div>
        </div>
    </div>

    <div class="recipe-grid-layout">
        <div class="drink-counter-row">
            <div class="drink-counter">
                <button type="button" id="decreaseBtn" class="counter-button" ${currentMultiplier === 1 ? 'disabled' : ''}>-</button>
                <span id="drinkCountText">${currentMultiplier} ${currentMultiplier === 1 ? 'Drink' : 'Drinks'}</span>
                <button type="button" id="increaseBtn" class="counter-button" aria-label="Increase servings">+</button>
            </div>
        </div>

        <div class="ingredients-list">
            <h3>Ingredients</h3>
            <ul>
                ${ingredients.map(ing => `
                    <li>
                        <span class="ingredient-measure">${escapeHtml(ing.quantity ?? '')} ${escapeHtml(ing.unit ?? '')}</span>
                        <span class="ingredient-name">${escapeHtml(ing.name ?? '')}</span>
                    </li>
                `).join('')}
            </ul>
        </div>
        <div class="instructions-text">
            <h3>How to mix</h3>
            <ol>
                ${instructionSteps.map(step => `
                    <li>${escapeHtml(step)}.</li>
                `).join('')}
            </ol>
        </div>
    </div>
`;

    document.getElementById('decreaseBtn')?.addEventListener('click', () => changeServings(-1));
    document.getElementById('increaseBtn')?.addEventListener('click', () => changeServings(1));
}

function renderRelatedPlaceholders(count = 4) {
    const section = document.getElementById('relatedRecipesSection');
    const grid = document.getElementById('relatedDrinksGrid');
    if (!grid) return;

    if (section) {
        section.style.display = '';
    }

    grid.innerHTML = Array.from({ length: count }, () => `
        <article class="recipe-card is-placeholder" aria-hidden="true">
            <div class="card-media is-fallback">
                <span class="card-media-placeholder">IMG</span>
            </div>
            <div class="card-content">
                <div class="card-top">
                    <div class="category-placeholder" style="display: flex; gap: 6px; flex-wrap: wrap;">
                        <span class="category-badge skeleton-pill">&nbsp;</span>
                    </div>
                    <h3 class="skeleton-line"></h3>
                </div>
                <p class="card-ingredients skeleton-line skeleton-line--short"></p>
                <div class="tag-row card-scores">
                    <span class="sweetness-score skeleton-pill"></span>
                    <span class="spirit-forward-score skeleton-pill"></span>
                </div>
            </div>
        </article>
    `).join('');
}
