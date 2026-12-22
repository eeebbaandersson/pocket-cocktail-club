package org.example.drinkapi.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.stream.Collectors;
import org.springframework.web.util.UriUtils;


@Component
public class ImageUrlResolver {

    private final String publicBaseUrl;

    public ImageUrlResolver(@Value("${app.storage.public-base-url:}") String publicBaseUrl) {
        this.publicBaseUrl = publicBaseUrl == null ? "" : publicBaseUrl.trim();
    }

    public String resolve(String imageKey) {
        if (imageKey == null || imageKey.isBlank() || publicBaseUrl.isEmpty()) {
            return null;
        }

        String normalizedBase = publicBaseUrl.replaceAll("/+$", "");
        String normalizedKey = imageKey.trim().replaceAll("^/+", "");

        String encodedKey = Arrays.stream(normalizedKey.split("/", -1))
                .map(segment -> UriUtils.encodePathSegment(segment, StandardCharsets.UTF_8))
                .collect(Collectors.joining("/"));

        return normalizedBase + "/" + encodedKey;
    }
}
