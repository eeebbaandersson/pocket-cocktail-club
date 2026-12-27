package org.example.drinkapi.dto;


import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

@Data
public class DrinkIngredientDTO {
    private String name;
    private double quantity;
    private String unit;

    @JsonProperty("isAlcoholic")
    private boolean isAlcoholic;

}
