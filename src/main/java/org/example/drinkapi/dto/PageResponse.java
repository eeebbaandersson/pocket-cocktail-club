package org.example.drinkapi.dto;

import java.util.List;

public record PageResponse<T>(
        List<T> content,
        int page,
        long totalElements,
        boolean hasNext
) {}
