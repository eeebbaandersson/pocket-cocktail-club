package org.example.drinkapi.controller;

import org.example.drinkapi.dto.DrinkDTO;
import org.example.drinkapi.dto.DrinkIngredientDTO;
import org.example.drinkapi.dto.PageResponse;
import org.example.drinkapi.exception.DrinkNotFoundException;
import org.example.drinkapi.service.DrinkService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(DrinkController.class)
class DrinkControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DrinkService drinkService;

    @Test
    void getDrinkByExactName_shouldReturnBadRequestWhenBlank() throws Exception {
        mockMvc.perform(get("/api/drinks/by-name").param("name", "   "))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(drinkService);
    }

    @Test
    void getById_shouldReturnBadRequestWhenIdIsNotInteger() throws Exception {
        mockMvc.perform(get("/api/drinks/not-an-id"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(drinkService);
    }

    @Test
    void getById_shouldReturnNotFoundWhenServiceThrows() throws Exception {
        when(drinkService.getById(999)).thenThrow(new DrinkNotFoundException("Recipe not found"));

        mockMvc.perform(get("/api/drinks/999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void getById_shouldReturnDrinkDto() throws Exception {
        DrinkDTO dto = sampleDto(1, "Margarita");
        when(drinkService.getById(1)).thenReturn(dto);

        mockMvc.perform(get("/api/drinks/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.name").value("Margarita"));
    }

    @Test
    void getDrinkByExactName_shouldDelegateAndReturnOk() throws Exception {
        DrinkDTO dto = sampleDto(1, "Margarita");
        when(drinkService.getDrinkByExactName("Margarita")).thenReturn(dto);

        mockMvc.perform(get("/api/drinks/by-name").param("name", "Margarita"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Margarita"));

        verify(drinkService).getDrinkByExactName("Margarita");
    }

    @Test
    void getRandom_shouldReturnDrinkDto() throws Exception {
        DrinkDTO dto = sampleDto(7, "Daiquiri");
        when(drinkService.getRandom()).thenReturn(dto);

        mockMvc.perform(get("/api/drinks/random"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.name").value("Daiquiri"));
    }


    @Test
    void getDrinks_shouldUseDefaultQueryParams() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getDrinks(null, 0, 20, "name", "asc")).thenReturn(response);

        mockMvc.perform(get("/api/drinks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.hasNext").value(false));

        verify(drinkService).getDrinks(null, 0, 20, "name", "asc");
    }

    @Test
    void getByMultipleIngredients_shouldBindRepeatedNamesParam() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getByMultipleIngredients(List.of("gin", "lime"), 0, 20, "name", "asc"))
                .thenReturn(response);

        mockMvc.perform(get("/api/drinks/search/ingredients")
                        .param("names", "gin")
                        .param("names", "lime"))
                .andExpect(status().isOk());

        verify(drinkService).getByMultipleIngredients(List.of("gin", "lime"), 0, 20, "name", "asc");
    }

    @Test
    void searchTerms_shouldBindRepeatedTermsParam() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.searchTerms(List.of("sour", "tiki"), 1, 10, "id", "desc"))
                .thenReturn(response);

        mockMvc.perform(get("/api/drinks/search/terms")
                        .param("terms", "sour")
                        .param("terms", "tiki")
                        .param("page", "1")
                        .param("size", "10")
                        .param("sortBy", "id")
                        .param("direction", "desc"))
                .andExpect(status().isOk());

        verify(drinkService).searchTerms(List.of("sour", "tiki"), 1, 10, "id", "desc");
    }

    @Test
    void getCombinedFilter_shouldPassOptionalParameters() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getFilteredDrinks("rum", 2, null, 0, 20, "name", "asc"))
                .thenReturn(response);

        mockMvc.perform(get("/api/drinks/filter/combined")
                        .param("spirit", "rum")
                        .param("sweetness", "2"))
                .andExpect(status().isOk());

        verify(drinkService).getFilteredDrinks("rum", 2, null, 0, 20, "name", "asc");
    }

    @Test
    void getByCategory_shouldDelegatePathVariableAndDefaults() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getByCategory("Classic", 0, 20, "name", "asc")).thenReturn(response);

        mockMvc.perform(get("/api/drinks/category/Classic"))
                .andExpect(status().isOk());

        verify(drinkService).getByCategory("Classic", 0, 20, "name", "asc");
    }

    @Test
    void universalSearch_shouldDelegateQueryParam() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.universalSearch("sour", 0, 20, "name", "asc")).thenReturn(response);

        mockMvc.perform(get("/api/drinks/search/all").param("query", "sour"))
                .andExpect(status().isOk());

        verify(drinkService).universalSearch("sour", 0, 20, "name", "asc");
    }

    @Test
    void getByIngredient_shouldDelegatePathVariable() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getByIngredient("gin", 0, 20, "name", "asc")).thenReturn(response);

        mockMvc.perform(get("/api/drinks/ingredient/gin"))
                .andExpect(status().isOk());

        verify(drinkService).getByIngredient("gin", 0, 20, "name", "asc");
    }

    @Test
    void getBySpiritForwardScore_shouldAllowMissingOptionalScore() throws Exception {
        PageResponse<DrinkDTO> response = new PageResponse<>(List.of(), 0, 0L, false);
        when(drinkService.getBySpiritForwardScore(null, 0, 20, "name", "asc")).thenReturn(response);

        mockMvc.perform(get("/api/drinks/spirit-forward"))
                .andExpect(status().isOk());

        verify(drinkService).getBySpiritForwardScore(null, 0, 20, "name", "asc");
    }

    private DrinkDTO sampleDto(Integer id, String name) {
        DrinkDTO dto = new DrinkDTO();
        dto.setId(id);
        dto.setName(name);
        return dto;
    }

    @Test
    void getById_shouldSerializeAlcoholFlagOnIngredients() throws Exception {
        DrinkIngredientDTO campari = new DrinkIngredientDTO();
        campari.setName("Campari");
        campari.setQuantity(20.0);
        campari.setUnit("ml");
        campari.setAlcoholic(true);

        DrinkIngredientDTO lime = new DrinkIngredientDTO();
        lime.setName("Lime juice");
        lime.setQuantity(15.0);
        lime.setUnit("ml");
        lime.setAlcoholic(false);

        DrinkDTO dto = sampleDto(12, "Jungle Bird");
        dto.setIngredients(List.of(campari, lime));

        when(drinkService.getById(12)).thenReturn(dto);

        mockMvc.perform(get("/api/drinks/12"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingredients[0].name").value("Campari"))
                .andExpect(jsonPath("$.ingredients[0].alcoholic").value(true))
                .andExpect(jsonPath("$.ingredients[1].name").value("Lime juice"))
                .andExpect(jsonPath("$.ingredients[1].alcoholic").value(false));
    }
}
