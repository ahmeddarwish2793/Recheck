package de.tudortmund.recheck.extraction;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Decides which extractor to use:
 *   1. the LLM, if an API key is configured
 *   2. the rule-based extractor if there is no key or the LLM fails
 * So ReCheck keeps working (with simpler results) when the LLM server is down,
 * the key is missing, or the answer is unusable.
 *
 * @Service is like @Component, but says "this class holds business logic".
 */
@Service
public class ExtractionService {

    // A logger writes messages to the console (better than System.out.println:
    // shows time, level and class name)
    private static final Logger log = LoggerFactory.getLogger(ExtractionService.class);

    private final LlmExtractor llmExtractor;
    private final RuleBasedExtractor ruleBasedExtractor;

    public ExtractionService(LlmExtractor llmExtractor, RuleBasedExtractor ruleBasedExtractor) {
        this.llmExtractor = llmExtractor;
        this.ruleBasedExtractor = ruleBasedExtractor;
    }

    public ExtractionResult extract(String prompt) {
        if (llmExtractor.isConfigured()) {
            try {
                List<Instruction> instructions = llmExtractor.extract(prompt);
                return new ExtractionResult(instructions, "llm:" + llmExtractor.getModel());
            } catch (Exception e) {
                // Don't crash: log the problem and fall back to the rules
                log.warn("LLM extraction failed, using rules instead: {}", e.toString());
            }
        } else {
            log.info("No LLM API key set, using rule-based extraction");
        }
        return new ExtractionResult(ruleBasedExtractor.extract(prompt), "rules");
    }
}