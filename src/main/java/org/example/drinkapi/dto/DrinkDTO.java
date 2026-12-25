package org.example.drinkapi.dto;

import lombok.Data;

import java.util.List;


@Data
public class DrinkDTO {
    private Integer id;
    private String name;
    private Integer sweetnessScore;
    private Integer spiritForwardScore;
    private String imageUrl;
    private List<String> categories;
    private String instructions;
    private List<DrinkIngredientDTO> ingredients;

}
