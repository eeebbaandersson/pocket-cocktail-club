package org.example.drinkapi.repository;

import org.example.drinkapi.model.Drink;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface DrinkRepository extends JpaRepository<Drink, Integer> {

    List<Drink> findByName(String name);

    @Modifying
    @Transactional
    @Query("UPDATE Drink d SET d.spiritForwardScore = :score " +
            "WHERE d.id = :id AND d.spiritForwardScore IS NULL")
    int backfillSpiritForwardScore(@Param("id") Integer id, @Param("score") Integer score);

    Page<Drink> findByNameContainingIgnoreCase(String name, Pageable pageable);

    Page<Drink> findByCategoriesNameIgnoreCase(String categoryName, Pageable pageable);

    Page<Drink> findByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(String name, String categoryName, Pageable pageable);

    Page<Drink> findByDrinkIngredientsIngredientNameIgnoreCase(String ingredientName, Pageable pageable);

    Page<Drink> findBySweetnessScoreAndDrinkIngredientsIngredientNameInIgnoreCase(Integer sweetness, List<String> ingredientNames, Pageable pageable);

    Page<Drink> findBySpiritForwardScore(Integer spiritForwardScore, Pageable pageable);

    @Query(value = "SELECT * FROM Drinks ORDER BY RANDOM() LIMIT 1", nativeQuery = true)
    Optional<Drink> findByRandomDrink();


    @Query(
            value = "SELECT d FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE LOWER(di.ingredient.name) IN :names " +
                    "GROUP BY d.id " +
                    "HAVING COUNT(DISTINCT LOWER(di.ingredient.name)) = :count",
            countQuery = "SELECT COUNT(DISTINCT d.id) FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE LOWER(di.ingredient.name) IN :names " +
                    "GROUP BY d.id " +
                    "HAVING COUNT(DISTINCT LOWER(di.ingredient.name)) = :count"
    )
    Page<Drink> findByAllIngredients(
            @Param("names") List<String> names,
            @Param("count") long count,
            Pageable pageable);


    Page<Drink> findByDrinkIngredientsIngredientNameInIgnoreCase(
            List<String> ingredientNames,
            Pageable pageable
    );

    Page<Drink> findBySweetnessScore(
            Integer sweetness,
            Pageable pageable
    );

    Page<Drink> findBySweetnessScoreAndSpiritForwardScore(
            Integer sweetness,
            Integer spiritForwardScore,
            Pageable pageable
    );

}
