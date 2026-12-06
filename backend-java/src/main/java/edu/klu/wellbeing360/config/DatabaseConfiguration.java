package edu.klu.wellbeing360.config;

import javax.sql.DataSource;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

@Configuration
public class DatabaseConfiguration {
    @Bean
    @Primary
    DataSource dataSource(DataSourceProperties properties) {
        String url = properties.getUrl();
        if (url != null && url.startsWith("postgres://")) {
            properties.setUrl("jdbc:postgresql://" + url.substring("postgres://".length()));
        } else if (url != null && url.startsWith("postgresql://")) {
            properties.setUrl("jdbc:postgresql://" + url.substring("postgresql://".length()));
        }
        return properties.initializeDataSourceBuilder().build();
    }
}
