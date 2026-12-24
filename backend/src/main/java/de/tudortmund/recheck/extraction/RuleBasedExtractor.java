package de.tudortmund.recheck.extraction;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fallback extraction: finds instructions with fixed text patterns (regular expressions).
 * Used when no LLM API key is set or the LLM call fails (see ExtractionService).
 *
 * How it works:
 *  1. Clean the prompt (curly quotes -> straight quotes).
 *  2. Split it into sentences / lines.
 *  3. Test each sentence against the patterns for the known rule types
 *     (em dashes, citations, word limit, banned words, tone, spelling).
 *  4. If no known pattern matched, but the sentence sounds like a lasting rule
 *     ("always ...", "never ...", "don't ..."), keep it as type OTHER.
 *  Sentences that match nothing (e.g. "Shorten this paragraph.") are one-time
 *  tasks and are ignored.
 *
 * Known limitation: it can't tell the user's instructions apart from the text
 * they want revised. If the pasted text itself contains "never ...", that
 * sentence may be picked up too. The LLM extractor handles this better.
 *
 * @Component tells Spring to create one object of this class and give it to
 * anyone who asks for it (here: ExtractionService).
 */
@Component
public class RuleBasedExtractor implements InstructionExtractor {

    // CASE_INSENSITIVE: "Avoid", "AVOID" and "avoid" all match.
    private static final int FLAGS = Pattern.CASE_INSENSITIVE;

    // "don't" or "do not" (after cleaning, the apostrophe is always ')
    private static final String DONT = "(?:don't|dont|do not)";

    // ---------- Patterns for the known rule types ----------

    // "avoid em dashes", "no em-dashes", "don't use —"
    private static final Pattern EM_DASH = Pattern.compile(
            "\\b(?:avoid|no|without|remove|never use|" + DONT + " use)\\b.*(?:em[ -]?dash|—)", FLAGS);

    // "keep all citations", "don't remove the references", "preserve sources"
    private static final Pattern CITATIONS = Pattern.compile(
            "\\b(?:keep|preserve|retain|maintain|" + DONT + " (?:remove|drop|delete|change)|never (?:remove|drop|delete))\\b"
                    + ".*\\b(?:citations?|references?|sources?)\\b", FLAGS);

    // "under 150 words", "at most 200 words", "no more than 80 words"
    // Group 1 = the number.
    private static final Pattern MAX_WORDS = Pattern.compile(
            "\\b(?:under|below|at most|no more than|not more than|maximum(?: of)?|max\\.?|less than|fewer than|"
                    + "not exceed(?:ing)?|within|up to)\\s+(\\d+)\\s+words\\b", FLAGS);

    // "avoid the word "delve"", "don't use the words "crucial" and "leverage""
    private static final Pattern AVOID_WORD_TRIGGER = Pattern.compile(
            "\\b(?:avoid|never use|" + DONT + " use|without)\\b.*\\b(?:words?|terms?|phrases?)\\b", FLAGS);
    // Anything in double quotes. Group 1 = the text inside.
    private static final Pattern QUOTED = Pattern.compile("\"([^\"]+)\"");

    // "formal tone", "academic style", "tone should be friendly"
    private static final String TONES = "(formal|informal|academic|professional|friendly|neutral|casual|polite)";
    private static final Pattern TONE = Pattern.compile(
            "\\b" + TONES + "\\s+(?:tone|style|register)\\b|\\btone\\s+(?:should be|must be|is)\\s+" + TONES + "\\b", FLAGS);

    // "British English", "US spelling"
    private static final Pattern SPELLING = Pattern.compile(
            "\\b(british|american|uk|us)\\s+(?:english|spelling)\\b", FLAGS);

    // ---------- Pattern for "sounds like a lasting rule" (type OTHER) ----------
    // Must appear at the START of the sentence.
    private static final Pattern GENERIC_RULE = Pattern.compile(
            "^(?:always|never|from now on|in (?:all|every|future) (?:answers?|responses?|replies|reply)|"
                    + "make sure|ensure|" + DONT + "|avoid|keep|only use|use only)\\b", FLAGS);

    // Split after . ! ? ; followed by space, or at line breaks.
    private static final Pattern SENTENCE_SPLIT = Pattern.compile("(?<=[.!?;])\\s+|\\R+");

    // List markers at the start of a line: "- ", "* ", "• ", "1. ", "2) "
    private static final Pattern LIST_MARKER = Pattern.compile("^(?:[-*•]|\\d+[.)])\\s+");

    @Override
    public List<Instruction> extract(String prompt) {
        // LinkedHashSet: keeps the order AND drops exact duplicates
        // (records compare by their values, so two equal Instructions count once).
        Set<Instruction> found = new LinkedHashSet<>();
        if (prompt == null || prompt.isBlank()) {
            return new ArrayList<>(found);
        }

        for (String sentence : splitIntoSentences(clean(prompt))) {
            List<Instruction> known = findKnownRules(sentence);
            if (!known.isEmpty()) {
                found.addAll(known);
            } else if (GENERIC_RULE.matcher(sentence).find()) {
                found.add(new Instruction(capitalize(sentence), InstructionType.OTHER, null));
            }
        }
        return new ArrayList<>(found);
    }

    /** Check one sentence against every known rule type. A sentence can contain several rules. */
    private List<Instruction> findKnownRules(String sentence) {
        List<Instruction> rules = new ArrayList<>();

        if (EM_DASH.matcher(sentence).find()) {
            rules.add(new Instruction("Avoid em dashes", InstructionType.NO_EM_DASH, null));
        }

        if (CITATIONS.matcher(sentence).find()) {
            rules.add(new Instruction("Keep all citations", InstructionType.KEEP_CITATIONS, null));
        }

        Matcher words = MAX_WORDS.matcher(sentence);
        if (words.find()) {
            String number = words.group(1);
            rules.add(new Instruction("At most " + number + " words", InstructionType.MAX_WORDS, number));
        }

        if (AVOID_WORD_TRIGGER.matcher(sentence).find()) {
            Matcher quoted = QUOTED.matcher(sentence);
            while (quoted.find()) { // one rule per quoted word
                String word = quoted.group(1).trim();
                rules.add(new Instruction("Avoid the word \"" + word + "\"", InstructionType.AVOID_WORD, word));
            }
        }

        Matcher tone = TONE.matcher(sentence);
        if (tone.find()) {
            // The tone word is in group 1 or group 2, depending on which half matched.
            String value = (tone.group(1) != null ? tone.group(1) : tone.group(2)).toLowerCase(Locale.ROOT);
            rules.add(new Instruction("Use a " + value + " tone", InstructionType.TONE, value));
        }

        Matcher spelling = SPELLING.matcher(sentence);
        if (spelling.find()) {
            String value = spelling.group(1).toLowerCase(Locale.ROOT);
            value = value.equals("uk") ? "british" : value.equals("us") ? "american" : value;
            rules.add(new Instruction("Use " + capitalize(value) + " English", InstructionType.SPELLING, value));
        }

        return rules;
    }

    /** Replace curly quotes/apostrophes with straight ones, so patterns only need one form. */
    private String clean(String text) {
        return text
                .replace('‘', '\'').replace('’', '\'')   // ‘ ’ -> '
                .replace('“', '"').replace('”', '"');    // “ ” -> "
    }

    /** Split into sentences/lines, remove list markers and empty parts. */
    private List<String> splitIntoSentences(String text) {
        List<String> sentences = new ArrayList<>();
        for (String part : SENTENCE_SPLIT.split(text)) {
            String sentence = LIST_MARKER.matcher(part.trim()).replaceFirst("").trim();
            if (!sentence.isEmpty()) {
                sentences.add(sentence);
            }
        }
        return sentences;
    }

    private String capitalize(String text) {
        return text.isEmpty() ? text : Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }
}