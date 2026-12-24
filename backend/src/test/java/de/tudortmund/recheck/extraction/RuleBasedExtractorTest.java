package de.tudortmund.recheck.extraction;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Plain JUnit tests: no Spring needed, we just create the extractor with "new".
 * Each test = one example prompt + the instructions we expect.
 */
class RuleBasedExtractorTest {

    private final RuleBasedExtractor extractor = new RuleBasedExtractor();

    @Test
    void oneTimeTaskIsIgnored() {
        List<Instruction> result = extractor.extract("Shorten this paragraph.");
        assertTrue(result.isEmpty());
    }

    @Test
    void emptyPromptGivesEmptyList() {
        assertTrue(extractor.extract("").isEmpty());
        assertTrue(extractor.extract(null).isEmpty());
    }

    @Test
    void findsEmDashRule() {
        List<Instruction> result = extractor.extract("Shorten this paragraph. Avoid em dashes.");
        assertEquals(List.of(new Instruction("Avoid em dashes", InstructionType.NO_EM_DASH, null)), result);
    }

    @Test
    void findsEmDashRuleWithCurlyApostrophe() {
        List<Instruction> result = extractor.extract("Don’t use em-dashes in the text.");
        assertEquals(InstructionType.NO_EM_DASH, result.get(0).type());
    }

    @Test
    void findsTwoRulesInOneSentence() {
        List<Instruction> result = extractor.extract("Rewrite this and keep all citations, but avoid em dashes.");
        assertEquals(2, result.size());
        assertEquals(InstructionType.NO_EM_DASH, result.get(0).type());
        assertEquals(InstructionType.KEEP_CITATIONS, result.get(1).type());
    }

    @Test
    void findsWordLimitWithNumber() {
        List<Instruction> result = extractor.extract("Summarize the text in no more than 150 words.");
        assertEquals(List.of(new Instruction("At most 150 words", InstructionType.MAX_WORDS, "150")), result);
    }

    @Test
    void findsEachAvoidedWord() {
        List<Instruction> result = extractor.extract("Never use the words “delve” and \"leverage\".");
        assertEquals(List.of(
                new Instruction("Avoid the word \"delve\"", InstructionType.AVOID_WORD, "delve"),
                new Instruction("Avoid the word \"leverage\"", InstructionType.AVOID_WORD, "leverage")
        ), result);
    }

    @Test
    void findsToneInBothWordOrders() {
        assertEquals("formal", extractor.extract("Use a formal tone.").get(0).value());
        assertEquals("academic", extractor.extract("The tone should be academic.").get(0).value());
    }

    @Test
    void findsSpellingAndNormalizesUk() {
        List<Instruction> result = extractor.extract("Please use UK spelling.");
        assertEquals(List.of(new Instruction("Use British English", InstructionType.SPELLING, "british")), result);
    }

    @Test
    void unknownLastingRuleBecomesOther() {
        List<Instruction> result = extractor.extract("Fix the grammar. Never change the meaning of a sentence.");
        assertEquals(List.of(new Instruction("Never change the meaning of a sentence.", InstructionType.OTHER, null)), result);
    }

    @Test
    void handlesBulletListAndRemovesDuplicates() {
        String prompt = """
                Improve this abstract.
                - Keep all citations
                - Avoid em dashes
                - Avoid em dashes
                """;
        List<Instruction> result = extractor.extract(prompt);
        assertEquals(2, result.size());
        assertEquals(InstructionType.KEEP_CITATIONS, result.get(0).type());
        assertEquals(InstructionType.NO_EM_DASH, result.get(1).type());
    }
}