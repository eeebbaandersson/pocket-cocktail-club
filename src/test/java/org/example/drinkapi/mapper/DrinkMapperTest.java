package org.example.drinkapi.mapper;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.dto.DrinkImportDTO;
import org.example.drinkapi.dto.IngredientImportDTO;
import org.example.drinkapi.model.Category;
import org.example.drinkapi.model.Drink;
import org.example.drinkapi.model.Ingredient;
import org.example.drinkapi.repository.CategoryRepository;
import org.example.drinkapi.repository.IngredientRepository;
import org.example.drinkapi.storage.ImageUrlResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DrinkMapperTest {

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private IngredientRepository ingredientRepository;

    @Mock
    private ImageUrlResolver imageUrlResolver;

    private DrinkMapper drinkMapper;

    @BeforeEach
    void setUp() {
        drinkMapper = new DrinkMapper(categoryRepository, ingredientRepository, imageUrlResolver);
    }

    @Test
    void shouldConvertDrinkEntityToDTO() {
        Category classic = new Category();
        classic.setName("Classic");

        Ingredient gin = new Ingredient();
        gin.setName("Gin");

        Drink drink = new Drink();
        drink.setId(42);
        drink.setName("Gin Fizz");
        drink.setInstructions("Shake with ice. Strain.");
        drink.setSweetnessScore(2);
        drink.setSpiritForwardScore(3);
        drink.setImageKey("drinks/gin-fizz.jpg");
        drink.setCategories(List.of(classic));

        var drinkIngredient = new org.example.drinkapi.model.DrinkIngredient();
        drinkIngredient.setDrink(drink);
        drinkIngredient.setIngredient(gin);
        drinkIngredient.setQuantity(60.0);
        drinkIngredient.setUnit("ml");
        drink.setDrinkIngredients(List.of(drinkIngredient));

        when(imageUrlResolver.resolve("drinks/gin-fizz.jpg"))
                .thenReturn("http://localhost:9000/drinks/drinks/gin-fizz.jpg");

        DrinkDTO dto = drinkMapper.convertToDTO(drink);

        assertThat(dto.getId()).isEqualTo(42);
        assertThat(dto.getName()).isEqualTo("Gin Fizz");
        assertThat(dto.getImageUrl()).isEqualTo("http://localhost:9000/drinks/drinks/gin-fizz.jpg");
        assertThat(dto.getCategories()).containsExactly("Classic");
        assertThat(dto.getIngredients()).hasSize(1);
        assertThat(dto.getIngredients().getFirst().getName()).isEqualTo("Gin");
        assertThat(dto.getIngredients().getFirst().getQuantity()).isEqualTo(60.0);
        assertThat(dto.getIngredients().getFirst().getUnit()).isEqualTo("ml");
    }

    @Test
    void shouldConvertDrinkImportDTOToEntityAndReuseExistingEntities() {
        Category existingCategory = new Category();
        existingCategory.setName("Sour");

        Ingredient existingIngredient = new Ingredient();
        existingIngredient.setName("Lime juice");
        existingIngredient.setAlcoholic(false);

        IngredientImportDTO ingDto = new IngredientImportDTO();
        ingDto.setName("Lime juice");
        ingDto.setQuantity(30.0);
        ingDto.setUnit("ml");
        ingDto.setAlcoholic(false);

        DrinkImportDTO importDTO = new DrinkImportDTO();
        importDTO.setName("Daiquiri");
        importDTO.setInstructions("Shake and strain.");
        importDTO.setSweetnessScore(2);
        importDTO.setSpiritForwardScore(3);
        importDTO.setImageKey("  drinks/daiquiri.jpg  ");
        importDTO.setCategoryNames(List.of("Sour"));
        importDTO.setIngredients(List.of(ingDto));

        when(categoryRepository.findByName("Sour")).thenReturn(Optional.of(existingCategory));
        when(ingredientRepository.findByName("Lime juice")).thenReturn(Optional.of(existingIngredient));

        Drink drink = drinkMapper.convertToEntity(importDTO);

        assertThat(drink.getName()).isEqualTo("Daiquiri");
        assertThat(drink.getImageKey()).isEqualTo("drinks/daiquiri.jpg");
        assertThat(drink.getCategories()).containsExactly(existingCategory);
        assertThat(drink.getDrinkIngredients()).hasSize(1);
        assertThat(drink.getDrinkIngredients().getFirst().getDrink()).isSameAs(drink);
        assertThat(drink.getDrinkIngredients().getFirst().getIngredient()).isSameAs(existingIngredient);

        verify(categoryRepository, never()).save(any());
        verify(ingredientRepository, never()).save(any());
    }

    @Test
    void shouldCreateAndSaveMissingCategoryAndIngredientOnImport() {
        IngredientImportDTO ingDto = new IngredientImportDTO();
        ingDto.setName("Yuzu juice");
        ingDto.setQuantity(25.0);
        ingDto.setUnit("ml");
        ingDto.setAlcoholic(false);

        DrinkImportDTO importDTO = new DrinkImportDTO();
        importDTO.setName("Yuzu Sour");
        importDTO.setCategoryNames(List.of("Modern"));
        importDTO.setIngredients(List.of(ingDto));
        importDTO.setImageKey("   ");

        when(categoryRepository.findByName("Modern")).thenReturn(Optional.empty());
        when(categoryRepository.save(any(Category.class))).thenAnswer(inv -> inv.getArgument(0));
        when(ingredientRepository.findByName("Yuzu juice")).thenReturn(Optional.empty());
        when(ingredientRepository.save(any(Ingredient.class))).thenAnswer(inv -> inv.getArgument(0));

        Drink drink = drinkMapper.convertToEntity(importDTO);

        assertThat(drink.getImageKey()).isNull();
        assertThat(drink.getCategories()).extracting(Category::getName).containsExactly("Modern");
        assertThat(drink.getDrinkIngredients()).hasSize(1);
        assertThat(drink.getDrinkIngredients().getFirst().getIngredient().getName()).isEqualTo("Yuzu juice");

        verify(categoryRepository).save(any(Category.class));
        verify(ingredientRepository).save(any(Ingredient.class));
    }

    @Test
    void shouldPropagateAlcoholicFlagForBothAlcoholicAndNonAlcoholicIngredients() {
        Ingredient campari = new Ingredient();
        campari.setName("Campari");
        campari.setAlcoholic(true);

        Ingredient lime = new Ingredient();
        lime.setName("Lime juice");
        lime.setAlcoholic(false);

        Drink drink = new Drink();
        drink.setId(10);
        drink.setName("Jungle Bird");
        drink.setCategories(List.of());

        var campariLink = new org.example.drinkapi.model.DrinkIngredient();
        campariLink.setDrink(drink);
        campariLink.setIngredient(campari);
        campariLink.setQuantity(20.0);
        campariLink.setUnit("ml");

        var limeLink = new org.example.drinkapi.model.DrinkIngredient();
        limeLink.setDrink(drink);
        limeLink.setIngredient(lime);
        limeLink.setQuantity(15.0);
        limeLink.setUnit("ml");

        drink.setDrinkIngredients(List.of(campariLink, limeLink));
        when(imageUrlResolver.resolve(any())).thenReturn(null);

        DrinkDTO dto = drinkMapper.convertToDTO(drink);

        assertThat(dto.getIngredients())
                .extracting(
                        ing -> ing.getName(),
                        ing -> ing.isAlcoholic()
                )
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("Campari", true),
                        org.assertj.core.groups.Tuple.tuple("Lime juice", false)
                );
    }
}
