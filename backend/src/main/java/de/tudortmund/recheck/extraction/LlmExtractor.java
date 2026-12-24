package de.tudortmund.recheck.extraction;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Extraction with an LLM: sends the prompt to an OpenAI-compatible
 * "Chat Completions" API (here: the university's Campus AI) and asks for
 * the lasting instructions as JSON.
 *
 * "Structured outputs" (a JSON schema in response_format) forces the model
 * to answer in exactly the shape we describe, so we can parse it safely.
 *
 * If anything goes wrong (no key, network error, strange answer) this class
 * throws an exception. ExtractionService catches it and uses the rules instead.
 */
@Component
public class LlmExtractor implements InstructionExtractor {

    /** What we tell the model to do. The user's prompt is sent separately. */
    static final String SYSTEM_PROMPT = """
            You analyse prompts that a user sends to ChatGPT to revise a text.
            Find the LASTING WRITING INSTRUCTIONS: rules about how the text must be
            written that should also apply to later revisions
            (e.g. "avoid em dashes", "keep all citations", "use a formal tone").

            Do NOT include:
            - the one-time task itself (e.g. "shorten this paragraph", "fix the grammar")
            - anything inside the text the user wants revised
            - greetings, questions or explanations

            For each instruction return:
            - text: a short imperative sentence in English, e.g. "Avoid em dashes"
            - type: one of
                NO_EM_DASH      the text must not contain em dashes
                KEEP_CITATIONS  citations/references must be kept
                MAX_WORDS       a maximum number of words
                AVOID_WORD      a word or phrase that must not be used (one instruction per word)
                TONE            a required tone or style
                SPELLING        a required variety of English (British/American)
                OTHER           any other lasting writing rule
            - value: the detail a checker needs, otherwise an empty string "":
                MAX_WORDS -> the number only, e.g. "150"
                AVOID_WORD -> the word, e.g. "delve"
                TONE -> one lowercase word, e.g. "formal"
                SPELLING -> "british" or "american"

            If there are no lasting instructions, return an empty list.
            """;

    /**
     * JSON schema of the answer we want: {"instructions":[{"text","type","value"}]}.
     * In strict mode every field must be "required". "value" is always a string
     * ("" when there is none), because not every server supports nullable types.
     */
    private static final String RESPONSE_SCHEMA = """
            {
              "type": "object",
              "properties": {
                "instructions": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "text":  { "type": "string" },
                      "type":  { "type": "string",
                                 "enum": ["NO_EM_DASH", "KEEP_CITATIONS", "MAX_WORDS", "AVOID_WORD",
                                          "TONE", "SPELLING", "OTHER"] },
                      "value": { "type": "string" }
                    },
                    "required": ["text", "type", "value"],
                    "additionalProperties": false
                  }
                }
              },
              "required": ["instructions"],
              "additionalProperties": false
            }
            """;

    /** The model's JSON answer (Jackson fills it in). */
    record LlmAnswer(List<Instruction> instructions) {
    }

    private final String apiKey;
    private final String model;
    private final RestClient restClient;
    private final JsonMapper jsonMapper;

    /**
     * @Value("${...}") reads a setting from application.properties.
     * JsonMapper (Jackson's JSON tool) is created by Spring Boot and injected here.
     */
    public LlmExtractor(@Value("${llm.api-key}") String apiKey,
                        @Value("${llm.model}") String model,
                        @Value("${llm.base-url}") String baseUrl,
                        @Value("${llm.timeout-seconds}") int timeoutSeconds,
                        JsonMapper jsonMapper) {
        this.apiKey = apiKey;
        this.model = model;
        this.jsonMapper = jsonMapper;

        // An HTTP client with a time limit, so a slow API can't block us forever
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory();
        requestFactory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    /** True if an API key is set. Without one we don't even try. */
    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    public String getModel() {
        return model;
    }

    @Override
    public List<Instruction> extract(String prompt) {
        if (!isConfigured()) {
            throw new IllegalStateException("No LLM API key configured (LLM_API_KEY)");
        }

        // The request body as nested Maps/Lists; RestClient turns it into JSON.
        Map<String, Object> body = Map.of(
                "model", model,
                "messages", List.of(
                        Map.of("role", "system", "content", SYSTEM_PROMPT),
                        Map.of("role", "user", "content", prompt)
                ),
                "response_format", Map.of(
                        "type", "json_schema",
                        "json_schema", Map.of(
                                "name", "instructions",
                                "strict", true,
                                "schema", jsonMapper.readTree(RESPONSE_SCHEMA)
                        )
                )
        );

        // POST <base-url>/chat/completions
        // retrieve().body(...) throws an exception for 4xx/5xx answers (e.g. wrong key).
        String responseJson = restClient.post()
                .uri("/chat/completions")
                .header("Authorization", "Bearer " + apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);

        return parseResponse(responseJson);
    }

    /**
     * Reads the instructions out of the API's answer.
     * The answer looks like:
     * {"choices":[{"message":{"content":"{\"instructions\":[...]}","refusal":null},"finish_reason":"stop"}]}
     * The model's JSON is a STRING inside "content", so we parse twice.
     *
     * Package-private (no "public") so the unit test can call it with a saved example.
     */
    List<Instruction> parseResponse(String responseJson) {
        JsonNode choice = jsonMapper.readTree(responseJson).path("choices").path(0);
        JsonNode message = choice.path("message");

        if (!message.path("refusal").isMissingNode() && !message.path("refusal").isNull()) {
            throw new IllegalStateException("Model refused: " + message.path("refusal").asString());
        }
        if ("length".equals(choice.path("finish_reason").asString())) {
            throw new IllegalStateException("Model answer was cut off (too long)");
        }
        String content = message.path("content").asString();
        if (content == null || content.isBlank()) {
            throw new IllegalStateException("No content in LLM response");
        }

        // Some models wrap JSON in ```json ... ```. Keep only the part from { to }.
        int start = content.indexOf('{');
        int end = content.lastIndexOf('}');
        if (start < 0 || end < start) {
            throw new IllegalStateException("LLM answer is not JSON: " + content);
        }
        LlmAnswer answer = jsonMapper.readValue(content.substring(start, end + 1), LlmAnswer.class);

        List<Instruction> result = new ArrayList<>();
        if (answer.instructions() != null) {
            for (Instruction instruction : answer.instructions()) {
                // The schema uses "" for "no value"; the rest of ReCheck uses null.
                String value = instruction.value() == null || instruction.value().isBlank()
                        ? null : instruction.value().trim();
                result.add(new Instruction(instruction.text(), instruction.type(), value));
            }
        }
        return result;
    }
}