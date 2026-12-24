package de.tudortmund.recheck.extraction;

/**
 * One lasting writing instruction found in a prompt.
 *
 * @param text  short readable text for the side panel, e.g. "At most 150 words"
 * @param type  what kind of rule this is (decides how it is checked later)
 * @param value the detail a checker needs, e.g. "150" for MAX_WORDS;
 *              null when the type needs no detail (e.g. NO_EM_DASH)
 */
public record Instruction(String text, InstructionType type, String value) {
}