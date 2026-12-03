/**
 * Shared measures of the green bands on phones – the start band (header, start page and lists) and the header band of
 * the tournament/dinner pages (`app-hero`). Equal values keep the band's edge, the card reaching into it and the faded
 * crest in the same place when switching between the pages (it looked like a layout shift otherwise).
 */

/** Minimum height of a band on phones (longer titles still make the tournament band taller). */
export const BAND_MIN_HEIGHT = 'max-sm:min-h-[9.5rem]';

/** The faded crest in the band's top right corner on phones. */
export const BAND_CREST = 'max-sm:-top-10 max-sm:-right-12 max-sm:size-52';
