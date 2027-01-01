package org.example.drinkapi.controller;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.dto.PageResponse;
import org.example.drinkapi.service.DrinkService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/drinks")
public class DrinkController {

    private final DrinkService drinkService;

    public DrinkController(DrinkService drinkService) {
        this.drinkService = drinkService;
    }

    @GetMapping
    public PageResponse<DrinkDTO> getDrinks(
            @RequestParam(required = false) String name,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getDrinks(name, page, size, sortBy, direction);
    }

    @GetMapping("/by-name")
    public ResponseEntity<DrinkDTO> getDrinkByExactName(@RequestParam String name) {
        if (name == null || name.isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(drinkService.getDrinkByExactName(name));
    }

    @GetMapping("/{id}")
    public DrinkDTO getById(@PathVariable Integer id) {
        return drinkService.getById(id);
    }

    @GetMapping("/{id}/related")
    public ResponseEntity<List<DrinkDTO>> getRelatedDrinks(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "4") int limit
    ) {
        return ResponseEntity.ok(drinkService.getRelatedDrinks(id, limit));
    }

    @GetMapping("/category/{category}")
    public PageResponse<DrinkDTO> getByCategory(
            @PathVariable String category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getByCategory(category, page, size, sortBy, direction);
    }

    @GetMapping("/search/all")
    public PageResponse<DrinkDTO> universalSearch(
            @RequestParam String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.universalSearch(query, page, size, sortBy, direction);
    }

    @GetMapping("/ingredient/{ingredient}")
    public PageResponse<DrinkDTO> getByIngredient(
            @PathVariable String ingredient,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getByIngredient(ingredient, page, size, sortBy, direction);
    }

    @GetMapping("/filter/combined")
    public PageResponse<DrinkDTO> getCombinedFilter(
            @RequestParam(required = false) String spirit,
            @RequestParam(required = false) Integer sweetness,
            @RequestParam(required = false) Integer spiritForwardScore,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getFilteredDrinks(
                spirit,
                sweetness,
                spiritForwardScore,
                page,
                size,
                sortBy,
                direction
        );
    }

    @GetMapping("/search/ingredients")
    public PageResponse<DrinkDTO> getByMultipleIngredients(
            @RequestParam List<String> names,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getByMultipleIngredients(names, page, size, sortBy, direction);
    }

    @GetMapping("/spirit-forward")
    public PageResponse<DrinkDTO> getBySpiritForwardScore(
            @RequestParam(required = false) Integer spiritForwardScore,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.getBySpiritForwardScore(spiritForwardScore, page, size, sortBy, direction);
    }

    @GetMapping("/search/terms")
    public PageResponse<DrinkDTO> searchTerms(
            @RequestParam List<String> terms,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String direction
    ) {
        return drinkService.searchTerms(terms, page, size, sortBy, direction);
    }

    @GetMapping("/random")
    public DrinkDTO getRandom() {
        return drinkService.getRandom();
    }
}
