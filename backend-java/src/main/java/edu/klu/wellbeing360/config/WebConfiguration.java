package edu.klu.wellbeing360.config;

import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfiguration implements WebMvcConfigurer {
    private final List<String> origins;

    public WebConfiguration(@Value("${wellbeing.frontend-url:}") String frontendUrl) {
        origins = new ArrayList<>(List.of("http://localhost:5173"));
        for (String configuredOrigin : frontendUrl.split(",")) {
            String origin = configuredOrigin.trim().replaceAll("/+$", "");
            if (!origin.isBlank() && !origins.contains(origin)) {
                origins.add(origin);
            }
        }
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/**")
                .allowedOrigins(origins.toArray(String[]::new))
                .allowedMethods("GET", "POST", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("Content-Type", "Accept", "Authorization")
                .allowCredentials(true)
                .maxAge(3600);
    }
}
