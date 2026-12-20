package org.example.drinkapi.service;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.dto.PageResponse;
import org.example.drinkapi.exception.DrinkNotFoundException;
import org.example.drinkapi.mapper.DrinkMapper;
import org.example.drinkapi.model.Drink;
import org.example.drinkapi.repository.DrinkRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

@Service
public class DrinkService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "name", "sweetnessScore", "spiritForwardScore", "id"
    );

    private final DrinkRepository drinkRepository;
    private final DrinkMapper drinkMapper;

    public DrinkService(DrinkRepository drinkRepository, DrinkMapper drinkMapper) {
        this.drinkRepository = drinkRepository;
        this.drinkMapper = drinkMapper;
    }

    public PageResponse<DrinkDTO> getDrinks(String name, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = (name != null && !name.isBlank())
                ? drinkRepository.findByNameContainingIgnoreCase(name.trim(), pageable)
                : drinkRepository.findAll(pageable);

        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getByCategory(String category, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        return toPageResponse(drinkRepository.findByCategoriesNameIgnoreCase(category, pageable));
    }

    public PageResponse<DrinkDTO> universalSearch(String query, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = drinkRepository.findByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(
                query, query, pageable
        );
        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getByIngredient(String ingredient, int page, int size, String sortBy, String direction) {
        if (ingredient == null || ingredient.isBlank()) {
            return new PageResponse<>(List.of(), Math.max(page, 0), 0L, false);
        }

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        List<String> terms = expandSpiritTerms(ingredient.trim());
        Page<Drink> drinks = drinkRepository.findByDrinkIngredientsIngredientNameInIgnoreCase(terms, pageable);
        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getSpiritAndSweetness(
            String spirit,
            Integer sweetness,
            int page,
            int size,
            String sortBy,
            String direction) {
        return getFilteredDrinks(spirit, sweetness, null, page, size, sortBy, direction);
    }

    public PageResponse<DrinkDTO> getFilteredDrinks(
            String spirit,
            Integer sweetness,
            Integer spiritForwardScore,
            int page,
            int size,
            String sortBy,
            String direction) {

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        boolean hasSpirit = spirit != null && !spirit.isBlank();
        List<String> terms = hasSpirit ? expandSpiritTerms(spirit.trim()) : null;

        Page<Drink> drinks;
        if (hasSpirit && sweetness != null) {
            drinks = drinkRepository.findBySweetnessScoreAndDrinkIngredientsIngredientNameInIgnoreCase(
                    sweetness, terms, pageable
            );
        } else if (hasSpirit) {
            drinks = drinkRepository.findByDrinkIngredientsIngredientNameInIgnoreCase(terms, pageable);
        } else if (sweetness != null && spiritForwardScore != null) {
            drinks = drinkRepository.findBySweetnessScoreAndSpiritForwardScore(sweetness, spiritForwardScore, pageable);
        } else if (sweetness != null) {
            drinks = drinkRepository.findBySweetnessScore(sweetness, pageable);
        } else if (spiritForwardScore != null) {
            drinks = drinkRepository.findBySpiritForwardScore(spiritForwardScore, pageable);
        } else {
            drinks = drinkRepository.findAll(pageable);
        }

        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getByMultipleIngredients(
            List<String> names,
            int page,
            int size,
            String sortBy,
            String direction) {

        if (names == null || names.isEmpty()) {
            return new PageResponse<>(List.of(), Math.max(page, 0), 0L, false);
        }

        List<String> lowerCaseNames = names.stream()
                .map(String::toLowerCase)
                .toList();

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = drinkRepository.findByAllIngredients(
                lowerCaseNames, (long) names.size(), pageable
        );
        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getBySpiritForwardScore(
            Integer spiritForwardScore,
            int page,
            int size,
            String sortBy,
            String direction) {

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = (spiritForwardScore == null)
                ? drinkRepository.findAll(pageable)
                : drinkRepository.findBySpiritForwardScore(spiritForwardScore, pageable);

        return toPageResponse(drinks);
    }

    public DrinkDTO getRandom() {
        return drinkRepository.findByRandomDrink()
                .map(drinkMapper::convertToDTO)
                .orElseThrow(() -> new DrinkNotFoundException("No drinks found"));
    }

    private List<String> expandSpiritTerms(String spirit) {
        List<String> searchTerms = new ArrayList<>();

        if (spirit.equalsIgnoreCase("whiskey")) {
            searchTerms.addAll(Arrays.asList(
                    "whiskey", "bourbon", "rye", "scotch",
                    "rye whiskey", "scottish whiskey", "Single malt scottish whiskey"
            ));
        } else if (spirit.equalsIgnoreCase("rum")) {
            searchTerms.addAll(Arrays.asList("white rum", "dark rum", "rum"));
        } else if (spirit.equalsIgnoreCase("coffee")) {
            searchTerms.addAll(Arrays.asList("espresso", "cold-brew", "coffee"));
        } else if (spirit.equalsIgnoreCase("liqueur")) {
            searchTerms.addAll(Arrays.asList("liqueur", "liqueur 43", "amaretto", "limoncello"));
        } else if (spirit.equalsIgnoreCase("bitter")) {
            searchTerms.addAll(Arrays.asList("aperol", "campari"));
        } else {
            searchTerms.add(spirit);
        }

        return searchTerms;
    }

    private Pageable buildPageable(int page, int size, String sortBy, String direction) {
        int safePage = Math.max(page, 0);
        int safeSize = (size <= 0) ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);

        String safeField = (sortBy != null && ALLOWED_SORT_FIELDS.contains(sortBy))
                ? sortBy
                : "name";

        Sort.Direction safeDirection = "desc".equalsIgnoreCase(direction)
                ? Sort.Direction.DESC
                : Sort.Direction.ASC;

        Sort sort = Sort.by(safeDirection, safeField);
        if (!"id".equals(safeField)) {
            sort = sort.and(Sort.by(Sort.Direction.ASC, "id"));
        }

        return PageRequest.of(safePage, safeSize, sort);
    }

    private PageResponse<DrinkDTO> toPageResponse(Page<Drink> page) {
        List<DrinkDTO> content = page.getContent().stream()
                .map(drinkMapper::convertToDTO)
                .toList();

        return new PageResponse<>(
                content,
                page.getNumber(),
                page.getTotalElements(),
                page.hasNext()
        );
    }
}
