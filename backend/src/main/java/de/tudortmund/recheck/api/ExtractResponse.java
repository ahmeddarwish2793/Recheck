package de.tudortmund.recheck.api;

import de.tudortmund.recheck.extraction.Instruction;

import java.util.List;

/**
 * JSON that POST /api/extract sends back:
 * {"instructions":[{"text":"Avoid em dashes","type":"NO_EM_DASH","value":null}],
 *  "source":"llm:qwen3.8-27b"}
 * source is "rules" when the fallback extractor was used.
 */
public record ExtractResponse(List<Instruction> instructions, String source) {
}