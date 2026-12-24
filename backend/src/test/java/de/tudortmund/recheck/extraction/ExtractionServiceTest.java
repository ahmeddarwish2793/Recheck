package de.tudortmund.recheck.extraction;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Tests the choice between LLM and rules, using a fake (mock) LlmExtractor
 * so no real API is called.
 */
class ExtractionServiceTest {

    private final LlmExtractor llm = mock(LlmExtractor.class);
    private final RuleBasedExtractor rules = new RuleBasedExtractor();
    private final ExtractionService service = new ExtractionService(llm, rules);

    @Test
    void usesLlmWhenItWorks() {
        when(llm.isConfigured()).thenReturn(true);
        when(llm.getModel()).thenReturn("test-model");
        when(llm.extract(anyString())).thenReturn(
                List.of(new Instruction("Use a formal tone", InstructionType.TONE, "formal")));

        ExtractionResult result = service.extract("Write formally please.");

        assertEquals("llm:test-model", result.source());
        assertEquals("formal", result.instructions().get(0).value());
    }

    @Test
    void fallsBackToRulesWhenLlmFails() {
        when(llm.isConfigured()).thenReturn(true);
        when(llm.extract(anyString())).thenThrow(new RuntimeException("timeout"));

        ExtractionResult result = service.extract("Shorten this. Avoid em dashes.");

        assertEquals("rules", result.source());
        assertEquals(InstructionType.NO_EM_DASH, result.instructions().get(0).type());
    }

    @Test
    void usesRulesWithoutKeyAndDoesNotCallLlm() {
        when(llm.isConfigured()).thenReturn(false);

        ExtractionResult result = service.extract("Keep all citations.");

        assertEquals("rules", result.source());
        verify(llm, never()).extract(anyString());
    }
}