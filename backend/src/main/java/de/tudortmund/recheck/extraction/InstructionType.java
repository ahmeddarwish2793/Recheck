package de.tudortmund.recheck.extraction;

/**
 * The kinds of instructions ReCheck knows.
 *
 * The type tells the later checkers (step 9) HOW to check a rule:
 * NO_EM_DASH can be checked by code, TONE needs an LLM (step 12),
 * OTHER is a rule we found but don't understand in detail yet.
 *
 * An enum is a fixed list of named values. Using it instead of plain
 * strings means a typo like "NO_EMDASH" is a compile error, not a bug.
 */
public enum InstructionType {
    NO_EM_DASH,      // "avoid em dashes"
    KEEP_CITATIONS,  // "keep all citations"
    MAX_WORDS,       // "at most 150 words"           value = "150"
    AVOID_WORD,      // "don't use the word "delve""   value = "delve"
    TONE,            // "use a formal tone"            value = "formal"
    SPELLING,        // "use British English"          value = "british"
    OTHER            // any other lasting rule, e.g. "never change the meaning"
}