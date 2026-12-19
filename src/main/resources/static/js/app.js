let allDrinks = [];
let currentSelectedSpirit = null;
let currentSweetnessValue = null;
let currentSpiritForwardValue = null;
let resultOperation = 0;
let hasFilterError = false;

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

    await loadAllDrinks();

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
            updateButtonCounter();
        });
    });

    if (slider) {
        slider.addEventListener('input', function () {
            currentSweetnessValue = Number(this.value);
            if (sweetnessContainer) sweetnessContainer.dataset.active = 'true';
            if (sweetnessValueEl) sweetnessValueEl.textContent = currentSweetnessValue;
            updateButtonCounter();
        });
    }

    if (spiritForwardSlider) {
        spiritForwardSlider.addEventListener('input', function () {
            currentSpiritForwardValue = Number(this.value);
            if (spiritForwardContainer) spiritForwardContainer.dataset.active = 'true';
            if (spiritForwardValueEl) spiritForwardValueEl.textContent = currentSpiritForwardValue;
            updateButtonCounter();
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
            const hasActiveFilter = Boolean(
                currentSelectedSpirit ||
                currentSweetnessValue !== null ||
                currentSpiritForwardValue !== null
            );

            if (!hasActiveFilter) return;

            const operation = ++resultOperation;
            let matches = getFilteredMatches();

            if (!currentSelectedSpirit &&
                currentSweetnessValue === null &&
                currentSpiritForwardValue !== null) {
                try {
                    const res = await fetch(
                        `/api/drinks/spirit-forward?spiritForwardScore=${currentSpiritForwardValue}`
                    );
                    if (!res.ok) {
                        const message = await extractErrorMessage(
                            res,
                            'Could not filter drinks by spirit-forward score.'
                        );
                        throw new Error(message);
                    }
                    matches = await res.json();
                } catch (err) {
                    console.error('Failed to fetch spirit-forward drinks:', err);
                    if (operation !== resultOperation) return;

                    hasFilterError = true;
                    clearCategorySelection();
                    const grid = document.getElementById('drinkDisplay');
                    if (grid) {
                        grid.innerHTML = `<p class="error-msg">${escapeHtml(err.message)}</p>`;
                    }

                    const resultsText = document.getElementById('resultsText');
                    if (resultsText) {
                        resultsText.textContent = 'Could not filter recipes.';
                    }

                    scrollToResults();
                    return;
                }
            }

            if (operation !== resultOperation) return;

            clearCategorySelection();
            renderDrinkGrid(matches);
            scrollToResults();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', (e) => {
            if (hasFilterError) return;
            sortAndRenderCurrent(e.target.value);
        });
    }

    const categoryChips = document.querySelectorAll('.category-chip');

    categoryChips.forEach(chip => {
        chip.addEventListener('click', function() {
            const selectedCategory = this.dataset.category.toLowerCase();
            const wasActive = this.classList.contains('active');


            categoryChips.forEach(c => c.classList.remove('active'));

            if (wasActive) {
               currentDisplayedDrinks = [...allDrinks];
                currentResultsTitle = 'Recipes';

               const currentSort = sortSelect ? sortSelect.value : 'name-asc';
               sortAndRenderCurrent(currentSort);
            } else {
                this.classList.add('active');

                const filtered = allDrinks.filter(drink =>
                    drink.categories && drink.categories.some(c => c.toLowerCase() === selectedCategory)
                );

               currentDisplayedDrinks = [...filtered];
               currentResultsTitle = `Category: ${this.innerText.trim()}`;

               const currentSort = sortSelect ? sortSelect.value : 'name-asc';

               sortAndRenderCurrent(currentSort);

            }
        });
    });

    if (backToTopBtn) {
        window.addEventListener('scroll', () => {
            if (window.scrollY > 600) {
                backToTopBtn.classList.add('visible');
            } else {
                backToTopBtn.classList.remove('visible');
            }
        });

        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }


});

/* --- API & DATA HÄMTNING --- */

async function loadAllDrinks() {
    const grid = document.getElementById('drinkDisplay');
    try {
        const response = await fetch('/api/drinks');
        if (!response.ok) {
            const message = await extractErrorMessage(
                response,
                'Could not fetch drink recipes. Please try again later.'
            );
            throw new Error(message);
        }

        allDrinks = await response.json();
        currentDisplayedDrinks = [...allDrinks];
        currentResultsTitle = 'Recipes';

        sortAndRenderCurrent('name-asc');
        updateButtonCounter();
        applyCategoryFromUrl();
    } catch (error) {
        console.error('Error loading drinks:', error);
        if (grid) {
            const safeMessage = escapeHtml(error.message || 'Could not fetch drink recipes.');
            grid.innerHTML = `<p class="error-msg">${safeMessage}</p>`;
        }
    }
}

/* --- SÖK & FILTERLOGIK --- */

function handleSearch() {
    const searchInput = document.getElementById('searchInput');
    if (!searchInput) return;

    clearCategorySelection();
    const rawQuery = searchInput.value.trim().toLowerCase();

    if (!rawQuery) {
        renderDrinkGrid(allDrinks, 'Recipes');
        return;
    }
    const searchTerms = rawQuery
            .split(',')
            .map(term => term.trim())
            .filter(term => term.length > 0);

        const results = allDrinks.filter(drink => {
            return searchTerms.every(term => {
                const nameMatch = drink.name.toLowerCase().includes(term);
                const categoryMatch = drink.categories && drink.categories.some(c => c.toLowerCase().includes(term));
                const ingredientMatch = drink.ingredients && drink.ingredients.some(i => i.name.toLowerCase().includes(term));

                return nameMatch || categoryMatch || ingredientMatch;
            });
        });

    renderDrinkGrid(results, `Result for "${rawQuery}"`);
    scrollToResults();
}

function getFilteredMatches() {
    const hasSpirit = Boolean(currentSelectedSpirit);
    const hasSweetness = currentSweetnessValue !== null;
    const hasSpiritForward = currentSpiritForwardValue !== null;

    if (!hasSpirit && !hasSweetness && !hasSpiritForward) return [];

    return allDrinks.filter(drink => {
        let matches = true;

        if (hasSpirit) {
            let searchTerms = [];
            const selected = currentSelectedSpirit.toLowerCase();

            if (selected === "whiskey") {
                searchTerms = ["whiskey", "bourbon", "rye", "scotch", "rye whiskey", "scottish whiskey", "single malt scottish whiskey"];
            } else if (selected === "rum") {
                searchTerms = ["white rum", "dark rum", "rum"];
            } else if (selected === "coffee") {
                searchTerms = ["espresso", "cold-brew", "coffee"];
            } else if (selected === "liqueur") {
                searchTerms = ["liqueur", "liqueur 43", "amaretto", "limoncello"];
            } else if (selected === "bitter") {
                searchTerms = ["aperol", "campari"];
            } else {
                searchTerms = [selected];
            }

            const spiritMatch = drink.ingredients.some(ing => {
                const ingName = ing.name.toLowerCase();
                return searchTerms.some(term => new RegExp(`\\b${term}\\b`, 'i').test(ingName));
            });

            matches = matches && spiritMatch;
        }

        if (hasSweetness) {
            const sweetness = drink.sweetnessScore ?? drink.sweetness_score;
            matches = matches && Number(sweetness) === Number(currentSweetnessValue);
        }

        if (hasSpiritForward) {
            const spiritForward = drink.spiritForwardScore ?? drink.spirit_forward_score;
            matches = matches && Number(spiritForward) === Number(currentSpiritForwardValue);
        }

        return matches;
    });
}

function handleResetFilter() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    const spiritButtons = document.querySelectorAll('.spirit-btn');
    spiritButtons.forEach(btn => btn.classList.remove('active'));
    currentSelectedSpirit = null;

    const categoryChips = document.querySelectorAll('.category-chip');
    categoryChips.forEach(chip => chip.classList.remove('active'));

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

    currentDisplayedDrinks = [...allDrinks];
    currentResultsTitle = 'Recipes';
    const sortSelect = document.getElementById('sortSelect');
    const currentSort = sortSelect ? sortSelect.value : 'name-asc';
    sortAndRenderCurrent(currentSort);

    updateButtonCounter();
}


/* --- PRESENTATION & RENDERING --- */

let currentDisplayedDrinks = [];
let currentResultsTitle = 'Recipes';


function clearCategorySelection() {
    document.querySelectorAll('.category-chip.active')
        .forEach(chip => chip.classList.remove('active'));
}

function renderDrinkGrid(drinks, customTitle = null) {
    hasFilterError = false;
    ++resultOperation;
    currentDisplayedDrinks = [...drinks];
    const parts = [];
    if (currentSelectedSpirit) parts.push(currentSelectedSpirit.toUpperCase());
    if (currentSweetnessValue !== null) parts.push(`Sweetness ${currentSweetnessValue}`);
    if (currentSpiritForwardValue !== null) parts.push(`Spirit Forward ${currentSpiritForwardValue}`);

    currentResultsTitle = customTitle ?? (parts.length > 0 ? parts.join(' • ') : 'Recipes');


    const grid = document.getElementById('drinkDisplay');
    const resultsText = document.getElementById('resultsText');

    if (!grid) return;
    grid.innerHTML = '';

    if (resultsText) {
        resultsText.innerText = `${currentResultsTitle} (${drinks.length})`;
    }

    if (drinks.length === 0) {
        grid.innerHTML = '<p class="no-results">No recipes found for your search.</p>';
        return;
    }

    drinks.forEach(drink => {
        const card = document.createElement('article');
        card.className = 'recipe-card';

        const categoriesHtml = drink.categories && drink.categories.length > 0
            ? drink.categories.map(cat => `<span class="category-badge">${cat}</span>`).join('')
            : `<span class="category-badge" style="visibility: hidden;">&nbsp;</span>`;

        const ingredientsFormatted = drink.ingredients && drink.ingredients.length > 0
            ? drink.ingredients.map(ing => ing.name).join(' \u2011 ') : '';

        const drinkImageSrc = drink.imageUrl?.trim();

        card.innerHTML = `
    <div class="card-media ${drinkImageSrc ? '' : 'is-fallback'}">
        ${drinkImageSrc ? `
            <img
                src="${escapeHtml(drinkImageSrc)}"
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
            <h3>${drink.name}</h3>
        </div>

        <p class="card-ingredients">${ingredientsFormatted}</p>

        <div class="tag-row card-scores">
            <span class="sweetness-score">Sweetness: ${drink.sweetnessScore}</span>
            <span class="spirit-forward-score">Spirit forward: ${drink.spiritForwardScore}</span>
        </div>
    </div>
`;

        card.addEventListener('click', () => {
            const drinkName = encodeURIComponent(drink.name);
            window.location.href = `recipeDetail.html?name=${drinkName}`;
        });

        grid.append(card);
    });

}

function sortAndRenderCurrent(sortType) {
    let sorted = [...currentDisplayedDrinks];

    if (sortType === 'name-asc') {
        sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortType === 'name-desc') {
        sorted.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortType === 'sweetness-asc') {
        sorted.sort((a, b) => a.sweetnessScore - b.sweetnessScore);
    } else if (sortType === 'sweetness-desc') {
        sorted.sort((a, b) => b.sweetnessScore - a.sweetnessScore);
    }

    renderDrinkGrid(sorted, currentResultsTitle);
}

function handleRandomDrink() {
    if (!allDrinks || allDrinks.length === 0) return;

    clearCategorySelection();
    const randomIndex = Math.floor(Math.random() * allDrinks.length);
    const randomDrink = allDrinks[randomIndex];

    renderDrinkGrid([randomDrink], `Result: ${randomDrink.name}`);

    scrollToResults();
}

function applyCategoryFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const categoryParam = params.get('category');
    if (!categoryParam || !allDrinks || allDrinks.length === 0) return;

    const targetCategory = categoryParam.trim().toLowerCase();
    const categoryChips = document.querySelectorAll('.category-chip');
    const matchingChip = Array.from(categoryChips).find(
        chip => (chip.dataset.category || chip.textContent).trim().toLowerCase() === targetCategory
    );

    if (!matchingChip) return;

    categoryChips.forEach(c => c.classList.remove('active'));
    matchingChip.classList.add('active');

    const filtered = allDrinks.filter(drink =>
        drink.categories && drink.categories.some(c => c.toLowerCase() === targetCategory)
    );

    currentDisplayedDrinks = [...filtered];
    currentResultsTitle = `Category: ${matchingChip.innerText.trim()}`;
    const sortSelect = document.getElementById('sortSelect');
    const currentSort = sortSelect ? sortSelect.value : 'name-asc';
    sortAndRenderCurrent(currentSort);

    window.history.replaceState({}, '', 'index.html');
    scrollToResults();
}

/* --- HELPERS --- */

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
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

function updateButtonCounter() {
    const showResultButton = document.getElementById('showResultsButton');
    if (!showResultButton || !allDrinks || allDrinks.length === 0) return;

    if (!currentSelectedSpirit && currentSweetnessValue === null && currentSpiritForwardValue === null) {
        showResultButton.innerText = "Show Matches";
        showResultButton.disabled = true;
        showResultButton.style.opacity = "0.5";
        return;
    }

    const matches = getFilteredMatches();

    if (matches.length > 0) {
        showResultButton.innerText = `Show Matches (${matches.length})`;
        showResultButton.disabled = false;
        showResultButton.style.opacity = "1";
    } else {
        showResultButton.innerText = "No matches found";
        showResultButton.disabled = true;
        showResultButton.style.opacity = "0.3";
    }
}

function scrollToResults() {
    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
        mainContent.scrollIntoView({behavior: 'smooth'});
    }
}
