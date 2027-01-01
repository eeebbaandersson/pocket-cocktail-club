package org.example.drinkapi.repository;

import org.example.drinkapi.model.Drink;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface DrinkRepository extends JpaRepository<Drink, Integer>, JpaSpecificationExecutor<Drink> {

    List<Drink> findByName(String name);

    @Modifying
    @Transactional
    @Query("UPDATE Drink d SET d.spiritForwardScore = :score " +
            "WHERE d.id = :id AND d.spiritForwardScore IS NULL")
    int backfillSpiritForwardScore(@Param("id") Integer id, @Param("score") Integer score);

    Optional<Drink> findFirstByNameIgnoreCaseOrderByIdAsc(String name);

    Page<Drink> findByNameContainingIgnoreCase(String name, Pageable pageable);

    Page<Drink> findByCategoriesNameIgnoreCase(String categoryName, Pageable pageable);

    Page<Drink> findDistinctByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(String name, String categoryName, Pageable pageable);

    @Query(
            value = "SELECT DISTINCT d FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE LOWER(di.ingredient.name) IN :names",
            countQuery = "SELECT COUNT(DISTINCT d.id) FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE LOWER(di.ingredient.name) IN :names"
    )
    Page<Drink> findDistinctByIngredientNamesInIgnoreCase(
            @Param("names") List<String> names,
            Pageable pageable
    );

    @Query(
            value = "SELECT DISTINCT d FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE d.sweetnessScore = :sweetness " +
                    "AND LOWER(di.ingredient.name) IN :names",
            countQuery = "SELECT COUNT(DISTINCT d.id) FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE d.sweetnessScore = :sweetness " +
                    "AND LOWER(di.ingredient.name) IN :names"
    )
    Page<Drink> findDistinctBySweetnessAndIngredientNamesInIgnoreCase(
            @Param("sweetness") Integer sweetness,
            @Param("names") List<String> names,
            Pageable pageable
    );

    @Query(
            value = "SELECT DISTINCT d FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE (:hasSpirit = false OR LOWER(di.ingredient.name) IN :names) " +
                    "AND (:sweetness IS NULL OR d.sweetnessScore = :sweetness) " +
                    "AND (:spiritForwardScore IS NULL OR d.spiritForwardScore = :spiritForwardScore)",
            countQuery = "SELECT COUNT(DISTINCT d.id) FROM Drink d " +
                    "JOIN d.drinkIngredients di " +
                    "WHERE (:hasSpirit = false OR LOWER(di.ingredient.name) IN :names) " +
                    "AND (:sweetness IS NULL OR d.sweetnessScore = :sweetness) " +
                    "AND (:spiritForwardScore IS NULL OR d.spiritForwardScore = :spiritForwardScore)"
    )
    Page<Drink> findFilteredDrinks(
            @Param("hasSpirit") boolean hasSpirit,
            @Param("names") List<String> names,
            @Param("sweetness") Integer sweetness,
            @Param("spiritForwardScore") Integer spiritForwardScore,
            Pageable pageable
    );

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
            Pageable pageable
    );

    Page<Drink> findBySweetnessScore(Integer sweetness, Pageable pageable);

    Page<Drink> findBySweetnessScoreAndSpiritForwardScore(
            Integer sweetness,
            Integer spiritForwardScore,
            Pageable pageable
    );

    List<Drink> findByIdNot(Integer id);
}
