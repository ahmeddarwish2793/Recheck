package de.tudortmund.recheck.api;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * A tiny endpoint that answers "I'm alive".
 * The extension calls it to show "Backend connected" in the side panel.
 *
 * @RestController = this class handles HTTP requests and returns data (JSON),
 *                   not HTML pages.
 * @RequestMapping("/api") = all paths in this class start with /api.
 */
@RestController
@RequestMapping("/api")
public class HealthController {

    /** GET http://localhost:8080/api/health */
    @GetMapping("/health")
    public HealthResponse health() {
        return new HealthResponse("ok", "recheck-backend", "0.1.0");
    }
}