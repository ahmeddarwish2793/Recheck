package de.tudortmund.recheck.api;

import de.tudortmund.recheck.extraction.ExtractionResult;
import de.tudortmund.recheck.extraction.ExtractionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * POST /api/extract – finds the lasting instructions in a prompt.
 *
 * The controller only handles HTTP (read JSON, check input, send JSON).
 * ExtractionService decides HOW to extract (LLM or rules).
 */
@RestController
@RequestMapping("/api")
public class ExtractController {

    private final ExtractionService extractionService;

    /**
     * Constructor injection: Spring sees that this controller needs an
     * ExtractionService and passes in the one it created.
     */
    public ExtractController(ExtractionService extractionService) {
        this.extractionService = extractionService;
    }

    /**
     * @RequestBody: turn the JSON body of the request into an ExtractRequest.
     * ResponseEntity lets us choose the HTTP status (200 OK or 400 Bad Request).
     */
    @PostMapping("/extract")
    public ResponseEntity<ExtractResponse> extract(@RequestBody ExtractRequest request) {
        if (request.prompt() == null || request.prompt().isBlank()) {
            return ResponseEntity.badRequest().build(); // 400: no prompt sent
        }
        ExtractionResult result = extractionService.extract(request.prompt());
        return ResponseEntity.ok(new ExtractResponse(result.instructions(), result.source()));
    }
}