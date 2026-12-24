package de.tudortmund.recheck.api;

/**
 * JSON the extension sends to POST /api/extract:
 * {"prompt": "Shorten this paragraph. Avoid em dashes."}
 * Spring turns that JSON into this record automatically.
 */
public record ExtractRequest(String prompt) {
}