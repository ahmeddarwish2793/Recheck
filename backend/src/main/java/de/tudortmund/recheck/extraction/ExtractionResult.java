package de.tudortmund.recheck.extraction;

import java.util.List;

/**
 * What ExtractionService returns: the instructions and WHO found them.
 *
 * @param instructions the lasting instructions (never null)
 * @param source       "llm:<model>" if the LLM answered, "rules" if the fallback was used.
 *                     Useful for debugging and later for the study logs.
 */
public record ExtractionResult(List<Instruction> instructions, String source) {
}