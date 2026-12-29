let currentMultiplier = 1;
let currentDrinkData = null;
let activeRecipeKeydownHandler = null;

const NAV_LIST_STORAGE_KEY = 'pcc_recipe_nav_list';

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

function slugifyDrinkName(name) {
    if (typeof name !== 'string') return '';
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function renderNotFound(content, identifier) {
    if (content) {
        content.innerHTML = `<p class="error-msg">Recipe "${escapeHtml(identifier)}" was not found.</p>`;
    }
}

function getIngredientSortRank(ing) {
    const name = (ing?.name || '').toLowerCase().trim();
    const qty = Number(ing?.quantity) || 0;
    const isAlcoholic = Boolean(
        ing?.isAlcoholic ?? ing?.is_alcoholic ?? ing?.alcoholic
    );

    // 6. Bitters / aromdroppar
    if (name.includes('bitter') || name.includes('blossom water')) return 6;

    // 5. Kolsyra / topping
    if (
        name.includes('soda') ||
        name.includes('ginger beer') ||
        name.includes('ginger ale') ||
        name.includes('cola')
    ) {
        return 5;
    }

    // 4. Textur / örter / grönt
    if (
        name.includes('egg') ||
        name.includes('cream') ||
        name.includes('mint') ||
        name.includes('basil') ||
        name.includes('cucumber')
    ) {
        return 4;
    }

    // 3. Syra och sötma (alltid EFTER bas/likör)
    if (name.includes('juice') || name.includes('syrup')) return 3;

    // 1. Bas-sprit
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

    // 2. Övrig alkohol (vermouth, campari, cointreau, champagne, floatad sprit)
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

function toSafeImageUrl(url) {
    if (typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/)/i.test(trimmed)) {
        return trimmed;
    }
    return null;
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
        // Svaret var inte giltig JSON – använd fallback
    }
    return fallbackMessage;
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
                <button type="button" id="decreaseBtn" class="counter-button" onclick="changeServings(-1)" ${currentMultiplier === 1 ? 'disabled' : ''}>-</button>
                <span id="drinkCountText">${currentMultiplier} ${currentMultiplier === 1 ? 'Drink' : 'Drinks'}</span>
                <button type="button" class="counter-button" onclick="changeServings(1)" aria-label="Increase servings">+</button>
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
}
