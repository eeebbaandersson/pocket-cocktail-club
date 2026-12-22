package org.example.drinkapi.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;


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
        return normalizedBase + "/" + normalizedKey;
    }
}
