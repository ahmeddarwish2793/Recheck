package de.tudortmund.recheck;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Entry point of the ReCheck backend.
 *
 * @SpringBootApplication tells Spring to scan this package (and all
 * sub-packages like "api") for classes such as controllers, and to set up
 * the web server automatically.
 */
@SpringBootApplication
public class RecheckApplication {

	public static void main(String[] args) {
		SpringApplication.run(RecheckApplication.class, args);
	}
}