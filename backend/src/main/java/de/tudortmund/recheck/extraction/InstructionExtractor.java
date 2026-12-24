package de.tudortmund.recheck.extraction;

import java.util.List;

/**
 * Anything that can find lasting instructions in a prompt.
 *
 * This is an interface: it only says WHAT an extractor can do, not HOW.
 * There are two implementations:
 *   - {@link LlmExtractor}: asks an LLM via the Campus AI (main one)
 *   - {@link RuleBasedExtractor}: fixed text patterns (fallback)
 * {@link ExtractionService} decides which one is used.
 */
public interface InstructionExtractor {

    /**
     * @param prompt the full text the user sent to ChatGPT
     * @return the lasting instructions found, in the order they appear (never null)
     */
    List<Instruction> extract(String prompt);
}