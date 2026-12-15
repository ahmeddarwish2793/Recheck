package de.tudortmund.recheck.api;

/**
 * The JSON body that /api/health sends back, e.g.
 * {"status":"ok","service":"recheck-backend","version":"0.1.0"}
 *
 * A record is a short way to write a class that only holds data:
 * Java creates the constructor and the getters for us.
 * Spring turns it into JSON automatically.
 */
public record HealthResponse(String status, String service, String version) {
}