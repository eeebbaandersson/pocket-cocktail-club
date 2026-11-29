package org.example.drinkapi.config;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.example.drinkapi.dto.DrinkImportDTO;
import org.example.drinkapi.mapper.DrinkMapper;
import org.example.drinkapi.model.Drink;
import org.example.drinkapi.repository.DrinkRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Configuration
@Slf4j
public class DatabaseInitializer {

    private final DrinkMapper drinkMapper;
    private final DrinkRepository drinkRepository;

    public DatabaseInitializer(DrinkMapper drinkMapper, DrinkRepository drinkRepository) {
        this.drinkMapper = drinkMapper;
        this.drinkRepository = drinkRepository;
    }

    @Bean
    CommandLineRunner initDatabase() {
        return args -> {
            try (InputStream inputStream = getClass().getResourceAsStream("/drink_data.json")) {
                ObjectMapper mapper = new ObjectMapper()
                        .configure(JsonParser.Feature.ALLOW_COMMENTS, true);

                List<DrinkImportDTO> dtos =
                        mapper.readValue(inputStream, new TypeReference<>() {});

                // Reject ambiguous source data before importing or updating anything.
                Set<String> names = new HashSet<>();
                for (DrinkImportDTO dto : dtos) {
                    if (dto.getName() == null || dto.getName().isBlank()
                            || !names.add(dto.getName())) {
                        throw new IllegalStateException(
                                "Missing or duplicate drink name in drink_data.json");
                    }
                }

                if (drinkRepository.count() == 0) {
                    for (DrinkImportDTO dto : dtos) {
                        drinkRepository.save(drinkMapper.convertToEntity(dto));
                    }
                    log.info("Imported {} drinks.", dtos.size());
                }

                // Run on every startup, including for an existing database.
                for (DrinkImportDTO dto : dtos) {
                    if (dto.getSpiritForwardScore() == null) {
                        log.warn("No spirit-forward score for {}.", dto.getName());
                        continue;
                    }

                    List<Drink> matches = drinkRepository.findByName(dto.getName());
                    if (matches.size() != 1) {
                        log.warn("Cannot backfill {}: found {} matching drinks.",
                                dto.getName(), matches.size());
                        continue;
                    }

                    drinkRepository.backfillSpiritForwardScore(
                            matches.getFirst().getId(), dto.getSpiritForwardScore());
                }
            } catch (Exception e) {
                throw new IllegalStateException("Database initialization failed", e);
            }
        };
    }
}
