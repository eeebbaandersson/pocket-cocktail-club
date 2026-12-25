let currentMultiplier = 1;
let currentDrinkData = null;

document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const rawId = params.get('id')?.trim() || '';
    const rawName = params.get('name')?.trim() || '';
    const content = document.getElementById('recipeContent');

    let url = null;
    let labelForError = rawName || rawId;

    if (rawId) {
        if (!/^\d+$/.test(rawId)) {
            renderNotFound(content, rawId);
            return;
        }
        url = `/api/drinks/${encodeURIComponent(rawId)}`;
    } else if (rawName) {
        url = `/api/drinks/by-name?name=${encodeURIComponent(rawName)}`;
    } else {
        if (content) content.innerHTML = '<p class="error-msg">No recipe specified.</p>';
        return;
    }

    try {
        const response = await fetch(url);

        if (response.status === 404) {
            renderNotFound(content, labelForError);
            return;
        }

        if (!response.ok) {
            const message = await extractErrorMessage(
                response,
                'Could not load recipe. Please try again later.'
            );
            throw new Error(message);
        }

        const drink = await response.json();
        currentDrinkData = {
            ...drink,
            ingredients: getSortedIngredients(drink?.ingredients)
        };
        renderFullRecipe(currentDrinkData);
    } catch (error) {
        console.error('Error loading recipe detail:', error);
        if (content) {
            const safeMessage = escapeHtml(error.message || 'Could not load recipe.');
            content.innerHTML = `<p class="error-msg">${safeMessage}</p>`;
        }
    }
});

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
        name.includes('gin') ||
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
    </div>

    <div class="recipe-header">
        <div class="recipe-title-section">
            <h2 class="recipe-title">${formattedTitle}</h2>

            <div class="category-wrapper">
                ${hasCategory ? drink.categories.map(cat => `
                        <a href="index.html?category=${encodeURIComponent(cat)}" class="category-link">${escapeHtml(cat)}</a>
                      `).join('')
        : ''
    }
            </div>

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
                <span id="drinkCountText">1 Drink</span>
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
