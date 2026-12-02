import { Pipe, PipeTransform } from '@angular/core';

/** Abbreviations whose full stop does not end a sentence (compared case-insensitively, without the dot). */
const ABBREVIATIONS = new Set(['inkl', 'ca', 'nr', 'bzw', 'evtl', 'ggf', 'usw', 'tel', 'str', 'max', 'min', 'gem', 'zzgl', 'etc', 'vs', 'dr', 'hr', 'fr']);

/**
 * Descriptions are easier to read on a phone with one sentence per paragraph: a full stop followed by a space starts a new
 * paragraph – an empty line in between (display only – the stored text is unchanged). Not after a single letter ("z. B."), a digit ("3. Dezember") or a
 * common abbreviation ("inkl. Getränke"). Use together with `white-space: pre-line`.
 */
export function withSentenceBreaks(text: string): string {
  return text.replace(/(\S+)\. +(?=\S)/g, (match: string, word: string) => {
    const bare = word.replace(/^[(„"']+/, '');
    const isLetter = /^\p{L}$/u.test(bare);
    const endsWithDigit = /\d$/.test(bare);
    if (isLetter || endsWithDigit || ABBREVIATIONS.has(bare.toLowerCase()) || /\.\p{L}$/u.test(bare)) {
      return match;
    }
    return `${word}.\n\n`;
  });
}

@Pipe({ name: 'sentenceBreaks' })
export class SentenceBreaksPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? withSentenceBreaks(value) : '';
  }
}
