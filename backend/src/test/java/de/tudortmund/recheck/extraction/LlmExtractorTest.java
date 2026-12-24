package de.tudortmund.recheck.extraction;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests the parts of LlmExtractor that don't need the internet:
 * reading saved example answers, and the "no key" check.
 * We never call the real API in unit tests (slow, not repeatable, needs the key).
 */
class LlmExtractorTest {

    private LlmExtractor extractorWithKey(String key) {
        return new LlmExtractor(key, "test-model", "http://localhost:1", 5, JsonMapper.builder().build());
    }

    @Test
    void readsInstructionsFromResponse() {
        // Shortened example of a real Chat Completions answer from Campus AI.
        // The model's JSON is a string inside "content", so its quotes are escaped (\").
        String response = """
                {
                  "id": "chatcmpl-123",
                  "object": "chat.completion",
                  "model": "Qwen/Qwen3.8-27B",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "{\\n  \\"instructions\\": [{\\"text\\":\\"Avoid em dashes\\",\\"type\\":\\"NO_EM_DASH\\",\\"value\\":\\"\\"},{\\"text\\":\\"At most 150 words\\",\\"type\\":\\"MAX_WORDS\\",\\"value\\":\\"150\\"}]\\n}",
                      "refusal": null,
                      "reasoning": "The user wants ..."
                    },
                    "finish_reason": "stop"
                  }]
                }
                """;

        List<Instruction> result = extractorWithKey("test-key").parseResponse(response);

        // "" from the model becomes null
        assertEquals(List.of(
                new Instruction("Avoid em dashes", InstructionType.NO_EM_DASH, null),
                new Instruction("At most 150 words", InstructionType.MAX_WORDS, "150")
        ), result);
    }

    @Test
    void acceptsJsonWrappedInCodeFence() {
        String response = """
                {"choices":[{"message":{"content":"```json\\n{\\"instructions\\":[{\\"text\\":\\"Use a formal tone\\",\\"type\\":\\"TONE\\",\\"value\\":\\"formal\\"}]}\\n```","refusal":null},"finish_reason":"stop"}]}
                """;
        List<Instruction> result = extractorWithKey("test-key").parseResponse(response);
        assertEquals("formal", result.get(0).value());
    }

    @Test
    void emptyListIsFine() {
        String response = """
                {"choices":[{"message":{"content":"{\\"instructions\\":[]}","refusal":null},"finish_reason":"stop"}]}
                """;
        assertTrue(extractorWithKey("test-key").parseResponse(response).isEmpty());
    }

    @Test
    void refusalThrows() {
        String response = """
                {"choices":[{"message":{"content":null,"refusal":"I can't help with that."},"finish_reason":"stop"}]}
                """;
        assertThrows(IllegalStateException.class, () -> extractorWithKey("test-key").parseResponse(response));
    }

    @Test
    void cutOffAnswerThrows() {
        String response = """
                {"choices":[{"message":{"content":"{\\"instructions\\":[{\\"text\\":\\"Avoid","refusal":null},"finish_reason":"length"}]}
                """;
        assertThrows(IllegalStateException.class, () -> extractorWithKey("test-key").parseResponse(response));
    }

    @Test
    void notConfiguredWithoutKey() {
        LlmExtractor extractor = extractorWithKey("");
        assertFalse(extractor.isConfigured());
        assertThrows(IllegalStateException.class, () -> extractor.extract("Avoid em dashes."));
    }
}