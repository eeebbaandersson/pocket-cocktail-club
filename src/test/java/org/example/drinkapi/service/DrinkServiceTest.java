package org.example.drinkapi.service;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.dto.PageResponse;
import org.example.drinkapi.exception.DrinkNotFoundException;
import org.example.drinkapi.mapper.DrinkMapper;
import org.example.drinkapi.model.Drink;
import org.example.drinkapi.repository.DrinkRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.*;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class DrinkServiceTest {

    @Mock
    private DrinkRepository drinkRepository;

    @Mock
    private DrinkMapper drinkMapper;

    private DrinkService drinkService;

    @BeforeEach
    void setUp() {
        drinkService = new DrinkService(drinkRepository, drinkMapper);
    }

    // ID & Exact Name Lookup

    @Test
    void getByID_shouldReturnMappedDtoWhenFound() {
        Drink drink = drinkWithId(1, "Margarita");
        DrinkDTO dto = dtoWithId(1, "Margarita");

        when(drinkRepository.findById(1)).thenReturn(Optional.of(drink));
        when(drinkMapper.convertToDTO(drink)).thenReturn(dto);

        DrinkDTO result = drinkService.getById(1);

        assertThat(result.getId()).isEqualTo(1);
        assertThat(result.getName()).isEqualTo("Margarita");
    }

    @Test
    void getById_shouldThrowNotFoundWhenMissing() {
        when(drinkRepository.findById(999)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> drinkService.getById(999))
                .isInstanceOf(DrinkNotFoundException.class);
    }

    @Test
    void getByID_shouldThrowIllegalArgumentExceptionWhenNull() {
        assertThatThrownBy(() -> drinkService.getById(null))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(drinkRepository);
    }

    @Test
    void getDrinkByExactName_shouldTrimAndUseExactCaseInsensitiveLookup() {
        Drink drink = drinkWithId(1, "Margarita");
        DrinkDTO dto = dtoWithId(1, "Margarita");

        when(drinkRepository.findFirstByNameIgnoreCaseOrderByIdAsc("Margarita"))
                .thenReturn(Optional.of(drink));
        when(drinkMapper.convertToDTO(drink)).thenReturn(dto);

        DrinkDTO result = drinkService.getDrinkByExactName(" Margarita ");

        assertThat(result.getId()).isEqualTo(1);
        verify(drinkRepository).findFirstByNameIgnoreCaseOrderByIdAsc("Margarita");
    }

    @Test
    void getDrinkByExactName_shouldThrowNotFoundWhenMissing() {
        when(drinkRepository.findFirstByNameIgnoreCaseOrderByIdAsc("Unknown"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> drinkService.getDrinkByExactName("Unknown"))
                .isInstanceOf(DrinkNotFoundException.class);
    }

    @Test
    void getDrinkByExactName_shouldThrowIllegalArgumentExceptionWhenNull() {
        assertThatThrownBy(() -> drinkService.getDrinkByExactName(" "))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> drinkService.getDrinkByExactName(null))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(drinkRepository);
    }

    // Pagination & Sort

    @Test
    void getDrinks_shouldClampNegativePageAndOversizedPageSize() {
        Page<Drink> page = new PageImpl<>(List.of(), PageRequest.of(0, 50), 0);
        when(drinkRepository.findAll(any(Pageable.class))).thenReturn(page);

        PageResponse<DrinkDTO> response = drinkService.getDrinks(null, -3, 500, "name", "asc");

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(drinkRepository).findAll(pageableCaptor.capture());

        Pageable used = pageableCaptor.getValue();
        assertThat(used.getPageNumber()).isZero();
        assertThat(used.getPageSize()).isEqualTo(50);
        assertThat(used.getSort()).isEqualTo(
                Sort.by(Sort.Direction.ASC, "name").and(Sort.by(Sort.Direction.ASC, "id"))
        );
        assertThat(response.page()).isZero();
        assertThat(response.hasNext()).isFalse();
    }

    @Test
    void getDrinks_shouldFallbackToDefaultSizeAndSafeSortField() {
        Page<Drink> page = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(drinkRepository.findAll(any(Pageable.class))).thenReturn(page);

        drinkService.getDrinks("  ", 0, 0, "DROP_TABLE", "desc");

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(drinkRepository).findAll(pageableCaptor.capture());

        Pageable used = pageableCaptor.getValue();
        assertThat(used.getPageSize()).isEqualTo(20);
        assertThat(used.getSort()).isEqualTo(
                Sort.by(Sort.Direction.DESC, "name").and(Sort.by(Sort.Direction.ASC, "id"))
        );
    }

    @Test
    void getDrinks_shouldNotDuplicateIdSortWhenSortingById() {
        Page<Drink> page = new PageImpl<>(List.of(), PageRequest.of(1, 10), 25);
        when(drinkRepository.findAll(any(Pageable.class))).thenReturn(page);

        drinkService.getDrinks(null, 1, 10, "id", "desc");

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(drinkRepository).findAll(pageableCaptor.capture());

        assertThat(pageableCaptor.getValue().getSort())
                .isEqualTo(Sort.by(Sort.Direction.DESC, "id"));
    }

    @Test
    void getDrinks_shouldTrimAndQueryContainingIgnoreCase() {
        Drink drink = drinkWithId(5, "Frozen Margarita");
        DrinkDTO dto = dtoWithId(5, "Frozen Margarita");
        Page<Drink> page = new PageImpl<>(List.of(drink), PageRequest.of(0, 20), 1);

        when(drinkRepository.findByNameContainingIgnoreCase(eq("margarita"), any(Pageable.class)))
                .thenReturn(page);

        PageResponse<DrinkDTO> response = drinkService.getDrinks(" margarita ", 0, 20, "name", "asc");

        assertThat(response.content()).hasSize(1);
        assertThat(response.totalElements()).isEqualTo(1);

    }

    // Guard clauses, spirit-expansion and filters

    @Test
    void getByIngredient_shouldReturnEmptyPageWithoutRepositoryCallWhenBlankOrNull() {
        PageResponse<DrinkDTO> blankResult = drinkService.getByIngredient("   ", 0, 20, "name", "asc");
        PageResponse<DrinkDTO> nullResult = drinkService.getByIngredient(null, -1, 20, "name", "asc");

        assertThat(blankResult.content()).isEmpty();
        assertThat(blankResult.totalElements()).isZero();
        assertThat(blankResult.page()).isZero();
        assertThat(blankResult.hasNext()).isFalse();

        assertThat(nullResult.content()).isEmpty();
        assertThat(nullResult.page()).isZero();

        verifyNoInteractions(drinkRepository);
    }

    @Test
    @SuppressWarnings("unchecked")
    void getByIngredient_shouldExpandWhiskeyTermsCaseInsensitively() {
        Page<Drink> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(drinkRepository.findDistinctByIngredientNamesInIgnoreCase(anyList(), any(Pageable.class)))
                .thenReturn(emptyPage);

        drinkService.getByIngredient("  WHISKEY  ", 0, 20, "name", "asc");

        ArgumentCaptor<List<String>> termsCaptor = ArgumentCaptor.forClass(List.class);
        verify(drinkRepository).findDistinctByIngredientNamesInIgnoreCase(termsCaptor.capture(), any(Pageable.class));

        assertThat(termsCaptor.getValue())
                .containsExactlyInAnyOrder(
                        "whiskey", "bourbon", "rye", "scotch",
                        "rye whiskey", "scottish whiskey", "single malt scottish whiskey", "tennessee whiskey"
                );
    }

    @Test
    void getByMultipleIngredients_shouldReturnEmptyPageWhenNullEmptyOrOnlyBlank() {
        PageResponse<DrinkDTO> nullList = drinkService.getByMultipleIngredients(null, 0, 20, "name", "asc");
        PageResponse<DrinkDTO> emptyList = drinkService.getByMultipleIngredients(List.of(), 0, 20, "name", "asc");
        PageResponse<DrinkDTO> blankOnly = drinkService.getByMultipleIngredients(List.of(" ", ""), 0, 20, "name", "asc");

        assertThat(nullList.content()).isEmpty();
        assertThat(emptyList.content()).isEmpty();
        assertThat(blankOnly.content()).isEmpty();

        verifyNoInteractions(drinkRepository);
    }

    @Test
    void searchTerms_shouldReturnEmptyPageWhenNullEmptyOrOnlyBlank() {
        PageResponse<DrinkDTO> nullInput = drinkService.searchTerms(null, 0, 20, "name", "asc");
        PageResponse<DrinkDTO> blankOnly = drinkService.searchTerms(List.of("   "), 0, 20, "name", "asc");

        assertThat(nullInput.content()).isEmpty();
        assertThat(blankOnly.content()).isEmpty();

        verifyNoInteractions(drinkRepository);
    }

    @Test
    @SuppressWarnings("unchecked")
    void getFilteredDrinks_shouldPassUnusedSentinelWhenSpiritIsMissing() {
        Page<Drink> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(drinkRepository.findFilteredDrinks(
                eq(false), anyList(), eq(2), eq(4), any(Pageable.class)
        )).thenReturn(emptyPage);

        drinkService.getFilteredDrinks("  ", 2, 4, 0, 20, "name", "asc");

        ArgumentCaptor<List<String>> termsCaptor = ArgumentCaptor.forClass(List.class);
        verify(drinkRepository).findFilteredDrinks(
                eq(false), termsCaptor.capture(), eq(2), eq(4), any(Pageable.class)
        );
        assertThat(termsCaptor.getValue()).containsExactly("__unused__");
    }

    // Category, universal search & spiritForwardScore

    @Test
    void getByCategory_shouldDelegateToRepositoryWithCategoryAndPageable() {
        Drink drink = drinkWithId(3, "Negroni");
        DrinkDTO dto = dtoWithId(3, "Negroni");
        Page<Drink> page = new PageImpl<>(List.of(drink), PageRequest.of(0, 20), 1);

        when(drinkRepository.findByCategoriesNameIgnoreCase(eq("Classic"), any(Pageable.class)))
                .thenReturn(page);
        when(drinkMapper.convertToDTO(drink)).thenReturn(dto);

        PageResponse<DrinkDTO> response = drinkService.getByCategory("Classic", 0, 20, "name", "asc");

        assertThat(response.content()).hasSize(1);
        assertThat(response.content().getFirst().getName()).isEqualTo("Negroni");
        verify(drinkRepository).findByCategoriesNameIgnoreCase(eq("Classic"), any(Pageable.class));
    }

    @Test
    void universalSearch_shouldPassQueryToBothNameAndCategoryParameters() {
        Page<Drink> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(drinkRepository.findDistinctByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(
                eq("sour"), eq("sour"), any(Pageable.class)
        )).thenReturn(emptyPage);

        PageResponse<DrinkDTO> response = drinkService.universalSearch("sour", 0, 20, "name", "asc");

        assertThat(response.content()).isEmpty();
        verify(drinkRepository).findDistinctByNameContainingIgnoreCaseOrCategoriesNameIgnoreCase(
                eq("sour"), eq("sour"), any(Pageable.class)
        );
    }

    @Test
    void getBySpiritForwardScore_shouldUseFindAllWhenScoreIsNull() {
        Page<Drink> emptyPage = new PageImpl<>(List.of(), PageRequest.of(0, 20), 0);
        when(drinkRepository.findAll(any(Pageable.class))).thenReturn(emptyPage);

        drinkService.getBySpiritForwardScore(null, 0, 20, "name", "asc");

        verify(drinkRepository).findAll(any(Pageable.class));
        verify(drinkRepository, never()).findBySpiritForwardScore(any(), any());
    }

    @Test
    void getBySpiritForwardScore_shouldDelegateWhenScoreIsProvided() {
        Drink drink = drinkWithId(8, "Old Fashioned");
        DrinkDTO dto = dtoWithId(8, "Old Fashioned");
        Page<Drink> page = new PageImpl<>(List.of(drink), PageRequest.of(0, 20), 1);

        when(drinkRepository.findBySpiritForwardScore(eq(5), any(Pageable.class))).thenReturn(page);
        when(drinkMapper.convertToDTO(drink)).thenReturn(dto);

        PageResponse<DrinkDTO> response = drinkService.getBySpiritForwardScore(5, 0, 20, "name", "asc");

        assertThat(response.totalElements()).isEqualTo(1);
        verify(drinkRepository).findBySpiritForwardScore(eq(5), any(Pageable.class));
        verify(drinkRepository, never()).findAll(any(Pageable.class));
    }

    // Random

    @Test
    void getRandom_shouldThrowNotFoundWhenRepositoryReturnsEmpty() {
        when(drinkRepository.findByRandomDrink()).thenReturn(Optional.empty());

        assertThatThrownBy(() -> drinkService.getRandom())
                .isInstanceOf(DrinkNotFoundException.class);
    }

    private Drink drinkWithId(Integer id, String name) {
        Drink drink = new Drink();
        drink.setId(id);
        drink.setName(name);
        return drink;
    }

    private DrinkDTO dtoWithId(Integer id, String name) {
        DrinkDTO dto = new DrinkDTO();
        dto.setId(id);
        dto.setName(name);
        return dto;
    }
}
