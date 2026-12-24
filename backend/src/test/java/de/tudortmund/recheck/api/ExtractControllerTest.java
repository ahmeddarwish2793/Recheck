package de.tudortmund.recheck.api;

import de.tudortmund.recheck.extraction.ExtractionResult;
import de.tudortmund.recheck.extraction.ExtractionService;
import de.tudortmund.recheck.extraction.Instruction;
import de.tudortmund.recheck.extraction.InstructionType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Tests only the HTTP side of /api/extract: JSON in, JSON out, 400 for bad input.
 *
 * @MockitoBean replaces the real ExtractionService with a fake ("mock")
 * whose answer we decide. So this test never calls OpenAI.
 */
@WebMvcTest(ExtractController.class)
class ExtractControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ExtractionService extractionService;

    @Test
    void returnsInstructionsAsJson() throws Exception {
        // "When the controller asks the service anything, answer with this:"
        when(extractionService.extract(anyString())).thenReturn(new ExtractionResult(
                List.of(new Instruction("Avoid em dashes", InstructionType.NO_EM_DASH, null)),
                "llm:test-model"));

        mockMvc.perform(post("/api/extract")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prompt\": \"Shorten this. Avoid em dashes.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instructions.length()").value(1))
                .andExpect(jsonPath("$.instructions[0].text").value("Avoid em dashes"))
                .andExpect(jsonPath("$.instructions[0].type").value("NO_EM_DASH"))
                .andExpect(jsonPath("$.source").value("llm:test-model"));
    }

    @Test
    void emptyPromptIsBadRequest() throws Exception {
        mockMvc.perform(post("/api/extract")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prompt\": \"  \"}"))
                .andExpect(status().isBadRequest());
    }
}