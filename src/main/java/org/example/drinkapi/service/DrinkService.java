package org.example.drinkapi.service;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.exception.DrinkNotFoundException;
import org.example.drinkapi.mapper.DrinkMapper;
import org.example.drinkapi.model.Drink;
import org.example.drinkapi.repository.DrinkRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class DrinkService {

    private final DrinkRepository drinkRepository;
    private final DrinkMapper drinkMapper;

    public DrinkService(DrinkRepository drinkRepository, DrinkMapper drinkMapper) {
        this.drinkRepository = drinkRepository;
        this.drinkMapper = drinkMapper;
    }

    public List<DrinkDTO> getDrinks(String name) {
        List<Drink> drinks;

        if (name != null) {
            drinks = drinkRepository.findByNameContainingIgnoreCase(name);
        } else {
            drinks = drinkRepository.findAll();
        }
        return drinks.stream().map(drinkMapper::convertToDTO).toList();
    }

    public List<DrinkDTO> getByCategory( String category) {
        return drinkRepository.findByCategoriesNameIgnoreCase(category)
                .stream().map(drinkMapper::convertToDTO).toList();
    }

    public List<DrinkDTO> universalSearch(String query) {
        List<Drink> drinks = drinkRepository.findByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(query, query);

        return drinks.stream().map(drinkMapper::convertToDTO).collect(Collectors.toList());
    }

    public List<DrinkDTO> getByIngredient(String ingredient) {
        return drinkRepository.findByDrinkIngredientsIngredientNameIgnoreCase(ingredient)
                .stream().map(drinkMapper::convertToDTO).toList();
    }

    public List<DrinkDTO> getSpiritAndSweetness(
           String spirit,
           Integer sweetness) {

        if (spirit == null || spirit.isBlank()) {
            throw new IllegalArgumentException("Spirit must not be blank");
        }

        List<String> searchTerms = new ArrayList<>();

        if (spirit.equalsIgnoreCase("whiskey")) {
            searchTerms.addAll(Arrays.asList("whiskey", "bourbon", "rye", "scotch", "rye whiskey", "scottish whiskey", "Single malt scottish whiskey"));
        } else if (spirit.equalsIgnoreCase("rum")) {
            searchTerms.addAll(Arrays.asList("white rum", "dark rum", "rum"));
        } else if (spirit.equalsIgnoreCase("coffee")) {
            searchTerms.addAll(Arrays.asList("espresso", "cold-brew", "coffee"));
        } else if (spirit.equalsIgnoreCase("liqueur")) {
            searchTerms.addAll(Arrays.asList("liqueur", "liqueur 43", "amaretto", "limoncello"));
        } else if (spirit.equalsIgnoreCase("bitter")) {
            searchTerms.addAll(Arrays.asList("aperol", "campari"));
        }
        else {
            searchTerms.add(spirit);
        }

        return drinkRepository.findBySweetnessScoreAndDrinkIngredientsIngredientNameInIgnoreCase(sweetness,searchTerms)
                .stream().map(drinkMapper::convertToDTO).toList();
    }

    public List<DrinkDTO> getByMultipleIngredients(List<String> names) {
        List<String> lowerCaseNames = names.stream()
                .map(String::toLowerCase)
                .toList();

        return drinkRepository.findByAllIngredients(lowerCaseNames,(long) names.size())
                .stream().map(drinkMapper::convertToDTO).toList();
    }

    public List<DrinkDTO> getBySpiritForwardScore(Integer spiritForwardScore) {
        if (spiritForwardScore == null ) {
            return drinkRepository.findAll()
                    .stream()
                    .map(drinkMapper::convertToDTO)
                    .toList();
        }

        return drinkRepository.findBySpiritForwardScore(spiritForwardScore)
                .stream()
                .map(drinkMapper::convertToDTO)
                .toList();
    }

    public DrinkDTO getRandom() {
        return drinkRepository.findByRandomDrink()
                .map(drinkMapper::convertToDTO)
                .orElseThrow(() -> new DrinkNotFoundException("No drinks found"));
    }
}
