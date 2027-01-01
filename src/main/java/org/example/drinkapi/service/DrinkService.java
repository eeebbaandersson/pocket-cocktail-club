package org.example.drinkapi.service;

import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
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
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class DrinkService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "name", "sweetnessScore", "spiritForwardScore", "id"
    );
    private static final List<String> SPIRIT_FAMILIES = List.of(
            "whiskey", "rum", "liqueur", "bitter", "tequila", "sparkling", "gin", "vodka"
    );

    private final DrinkRepository drinkRepository;
    private final DrinkMapper drinkMapper;
    private final Map<String, List<String>> expandedSpiritTermsByFamily;

    public DrinkService(DrinkRepository drinkRepository, DrinkMapper drinkMapper) {
        this.drinkRepository = drinkRepository;
        this.drinkMapper = drinkMapper;
        this.expandedSpiritTermsByFamily = buildExpandedSpiritTermsMap();
    }

    public PageResponse<DrinkDTO> getDrinks(String name, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = (name != null && !name.isBlank())
                ? drinkRepository.findByNameContainingIgnoreCase(name.trim(), pageable)
                : drinkRepository.findAll(pageable);

        return toPageResponse(drinks);
    }

    public DrinkDTO getById(Integer id) {
        if (id == null) {
            throw new IllegalArgumentException("Drink id must not be null");
        }

        return drinkRepository.findById(id)
                .map(drinkMapper::convertToDTO)
                .orElseThrow(() -> new DrinkNotFoundException("Recipe not found"));
    }

    public DrinkDTO getDrinkByExactName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Drink name must not be blank");
        }

        String trimmed = name.trim();
        return drinkRepository.findFirstByNameIgnoreCaseOrderByIdAsc(trimmed)
                .map(drinkMapper::convertToDTO)
                .orElseThrow(() -> new DrinkNotFoundException("Drink not found: " + trimmed));
    }

    public PageResponse<DrinkDTO> getByCategory(String category, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        return toPageResponse(drinkRepository.findByCategoriesNameIgnoreCase(category, pageable));
    }

    public PageResponse<DrinkDTO> universalSearch(String query, int page, int size, String sortBy, String direction) {
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        Page<Drink> drinks = drinkRepository.findDistinctByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(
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
        Page<Drink> drinks = drinkRepository.findDistinctByIngredientNamesInIgnoreCase(terms, pageable);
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
        List<String> terms = hasSpirit
                ? expandSpiritTerms(spirit.trim())
                : List.of("__unused__");

        Page<Drink> drinks = drinkRepository.findFilteredDrinks(
                hasSpirit,
                terms,
                sweetness,
                spiritForwardScore,
                pageable
        );

        return toPageResponse(drinks);
    }

    public PageResponse<DrinkDTO> getByMultipleIngredients(
            List<String> names,
            int page,
            int size,
            String sortBy,
            String direction) {

        if (names == null) {
            return new PageResponse<>(List.of(), Math.max(page, 0), 0L, false);
        }

        List<String> terms = names.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(name -> !name.isEmpty())
                .map(name -> name.toLowerCase(Locale.ROOT))
                .distinct()
                .toList();

        if (terms.isEmpty()) {
            return new PageResponse<>(List.of(), Math.max(page, 0), 0L, false);
        }

        Specification<Drink> specification = (root, query, cb) -> {
            List<Predicate> matches = new ArrayList<>();

            for (String term : terms) {
                // Treat LIKE wildcard characters in user input as literal characters.
                String escaped = term.replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");

                Subquery<Integer> match = query.subquery(Integer.class);
                Root<Drink> candidate = match.from(Drink.class);
                var ingredient = candidate.join("drinkIngredients").get("ingredient");

                match.select(cb.literal(1)).where(
                        cb.equal(candidate.get("id"), root.get("id")),
                        cb.like(
                                cb.lower(ingredient.<String>get("name")),
                                "%" + escaped + "%",
                                '\\'
                        )
                );
                matches.add(cb.exists(match));
            }

            return cb.and(matches.toArray(new Predicate[0]));
        };

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        return toPageResponse(drinkRepository.findAll(specification, pageable));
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

    public PageResponse<DrinkDTO> searchTerms(
            List<String> input,
            int page,
            int size,
            String sortBy,
            String direction) {

        List<String> terms = input == null ? List.of() : input.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(term -> !term.isEmpty())
                .map(term -> term.toLowerCase(Locale.ROOT))
                .distinct()
                .toList();

        if (terms.isEmpty()) {
            return new PageResponse<>(List.of(), Math.max(page, 0), 0L, false);
        }

        Specification<Drink> specification = (root, query, cb) -> {
            List<Predicate> matches = new ArrayList<>();

            for (String term : terms) {
                String escaped = term.replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                String pattern = "%" + escaped + "%";

                Subquery<Integer> categoryMatch = query.subquery(Integer.class);
                Root<Drink> categoryDrink = categoryMatch.from(Drink.class);
                var category = categoryDrink.join("categories");

                categoryMatch.select(cb.literal(1)).where(
                        cb.equal(categoryDrink.get("id"), root.get("id")),
                        cb.like(cb.lower(category.<String>get("name")), pattern, '\\')
                );

                Subquery<Integer> ingredientMatch = query.subquery(Integer.class);
                Root<Drink> ingredientDrink = ingredientMatch.from(Drink.class);
                var ingredient = ingredientDrink.join("drinkIngredients").get("ingredient");

                ingredientMatch.select(cb.literal(1)).where(
                        cb.equal(ingredientDrink.get("id"), root.get("id")),
                        cb.like(cb.lower(ingredient.<String>get("name")), pattern, '\\')
                );

                matches.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), pattern, '\\'),
                        cb.exists(categoryMatch),
                        cb.exists(ingredientMatch)
                ));
            }

            return cb.and(matches.toArray(new Predicate[0]));
        };

        Pageable pageable = buildPageable(page, size, sortBy, direction);
        return toPageResponse(drinkRepository.findAll(specification, pageable));
    }

    public DrinkDTO getRandom() {
        return drinkRepository.findByRandomDrink()
                .map(drinkMapper::convertToDTO)
                .orElseThrow(() -> new DrinkNotFoundException("No drinks found"));
    }

    @Transactional(readOnly = true)
    public List<DrinkDTO> getRelatedDrinks(Integer id, int limit) {
        if (id == null) {
            throw new IllegalArgumentException("Drink id must not be null");
        }

        int safeLimit = (limit <= 0) ? 4 : Math.min(limit, 12);

        Drink target = drinkRepository.findById(id)
                .orElseThrow(() -> new DrinkNotFoundException("Recipe not found"));

        SimilarityProfile targetProfile = SimilarityProfile.from(target, expandedSpiritTermsByFamily);
        List<Drink> candidates = drinkRepository.findByIdNot(id);

        Map<Integer, Integer> scoresById = new HashMap<>(candidates.size());
        for (Drink candidate : candidates) {
            SimilarityProfile candidateProfile = SimilarityProfile.from(candidate, expandedSpiritTermsByFamily);
            scoresById.put(candidate.getId(), scoreSimilarity(targetProfile, candidateProfile));
        }

        return candidates.stream()
                .sorted(Comparator
                        .comparingInt((Drink candidate) -> scoresById.getOrDefault(candidate.getId(), 0)).reversed()
                        .thenComparing(Drink::getName, Comparator.nullsLast(String::compareToIgnoreCase))
                        .thenComparing(Drink::getId, Comparator.nullsLast(Integer::compareTo)))
                .limit(safeLimit)
                .map(drinkMapper::convertToDTO)
                .toList();
    }

    private record SimilarityProfile(
            Set<String> categories,
            Set<String> ingredients,
            Set<String> spiritFamilies,
            Integer sweetnessScore,
            Integer spiritForwardScore
    ) {
        static SimilarityProfile from(Drink drink, Map<String, List<String>> expandedSpiritTermsByFamily) {
            Set<String> categories = extractCategoryNames(drink);
            Set<String> ingredients = extractIngredientNames(drink);
            Set<String> spiritFamilies = extractSpiritFamilies(ingredients, expandedSpiritTermsByFamily);
            return new SimilarityProfile(
                    categories,
                    ingredients,
                    spiritFamilies,
                    drink.getSweetnessScore(),
                    drink.getSpiritForwardScore()
            );
        }
    }

    private int scoreSimilarity(SimilarityProfile target, SimilarityProfile candidate) {
        int score = 0;
        score += countOverlap(target.categories(), candidate.categories()) * 30;
        score += countOverlap(target.ingredients(), candidate.ingredients()) * 25;
        score += countOverlap(target.spiritFamilies(), candidate.spiritFamilies()) * 35;
        score += scoreProximity(target.sweetnessScore(), candidate.sweetnessScore(), 20, 4);
        score += scoreProximity(target.spiritForwardScore(), candidate.spiritForwardScore(), 15, 4);
        return score;
    }

    private int countOverlap(Set<String> left, Set<String> right) {
        if (left.isEmpty() || right.isEmpty()) {
            return 0;
        }
        int matches = 0;
        for (String item : left) {
            if (right.contains(item)) {
                matches++;
            }
        }
        return matches;
    }

    private int scoreProximity(Integer targetScore, Integer candidateScore, int maxPoints, int penaltyPerStep) {
        if (targetScore == null || candidateScore == null) {
            return 0;
        }
        int diff = Math.abs(targetScore - candidateScore);
        return Math.max(0, maxPoints - diff * penaltyPerStep);
    }

    private static Set<String> extractCategoryNames(Drink drink) {
        if (drink == null || drink.getCategories() == null) {
            return Set.of();
        }
        return drink.getCategories().stream()
                .filter(Objects::nonNull)
                .map(c -> c.getName())
                .filter(Objects::nonNull)
                .map(name -> name.trim().toLowerCase(Locale.ROOT))
                .filter(name -> !name.isEmpty())
                .collect(Collectors.toSet());
    }

    private static Set<String> extractIngredientNames(Drink drink) {
        if (drink == null || drink.getDrinkIngredients() == null) {
            return Set.of();
        }
        return drink.getDrinkIngredients().stream()
                .filter(Objects::nonNull)
                .map(di -> di.getIngredient())
                .filter(Objects::nonNull)
                .map(ing -> ing.getName())
                .filter(Objects::nonNull)
                .map(name -> name.trim().toLowerCase(Locale.ROOT))
                .filter(name -> !name.isEmpty())
                .collect(Collectors.toSet());
    }

    private static Set<String> extractSpiritFamilies(
            Set<String> ingredientNames,
            Map<String, List<String>> expandedSpiritTermsByFamily) {
        if (ingredientNames.isEmpty()) {
            return Set.of();
        }
        Set<String> matched = new HashSet<>();
        for (String family : SPIRIT_FAMILIES) {
            List<String> expanded = expandedSpiritTermsByFamily.getOrDefault(family, List.of(family));
            boolean hitsAny = ingredientNames.stream().anyMatch(ing ->
                    expanded.stream().anyMatch(term ->
                            Pattern.compile("(?<![\\p{L}\\p{M}\\p{N}_])"
                                            + Pattern.quote(term)
                                            + "(?![\\p{L}\\p{M}\\p{N}_])")
                                    .matcher(ing)
                                    .find())
            );
            if (hitsAny) {
                matched.add(family);
            }
        }
        return matched;
    }

    private Map<String, List<String>> buildExpandedSpiritTermsMap() {
        Map<String, List<String>> map = new HashMap<>();
        for (String family : SPIRIT_FAMILIES) {
            map.put(family, expandSpiritTerms(family));
        }
        return Map.copyOf(map);
    }

    private List<String> expandSpiritTerms(String spirit) {
        String normalized = spirit.toLowerCase(Locale.ROOT);
        List<String> searchTerms = new ArrayList<>();

        switch (normalized) {
            case "whiskey" -> searchTerms.addAll(Arrays.asList("whiskey", "bourbon", "rye", "scotch",
                    "rye whiskey", "scottish whiskey", "single malt scottish whiskey", "tennessee whiskey"
            ));
            case "coffee" -> searchTerms.addAll(Arrays.asList("espresso", "cold-brew", "coffee"));
            case "rum" -> searchTerms.addAll(Arrays.asList("white rum", "dark rum", "rum"));
            case "liqueur" -> searchTerms.addAll(Arrays.asList("liqueur", "liqueur 43", "amaretto", "limoncello", "crème de menthe", "kahlua", "cointreau"));
            case "bitter" -> searchTerms.addAll(Arrays.asList("aperol", "campari"));
            case "tequila" -> searchTerms.addAll(Arrays.asList("tequila", "tequila blanco", "reposado tequila", "tequila añejo"));
            case "sparkling" -> searchTerms.addAll(Arrays.asList("champagne", "prosecco"));
            default -> searchTerms.add(normalized);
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
