import { withSentenceBreaks } from './sentence-breaks';

describe('withSentenceBreaks', () => {
  it('starts a new paragraph (empty line in between) after ". "', () => {
    expect(withSentenceBreaks('Das Turnier ist vorgabewirksam. Mitglieder haben Vorrang. Start 9 Uhr')).toBe(
      'Das Turnier ist vorgabewirksam.\n\nMitglieder haben Vorrang.\n\nStart 9 Uhr',
    );
  });

  it('works for ALL CAPS texts too', () => {
    expect(withSentenceBreaks('DAS TURNIER IST VORGABEWIRKSAM. MITGLIEDER HABEN VORRANG.')).toBe('DAS TURNIER IST VORGABEWIRKSAM.\n\nMITGLIEDER HABEN VORRANG.');
  });

  it('keeps abbreviations, single letters and numbers together', () => {
    expect(withSentenceBreaks('3-Gänge Menü inkl. Getränke, z. B. Wein. Ab 19.00 Uhr am 3. Dezember, ca. 40 Plätze.')).toBe(
      '3-Gänge Menü inkl. Getränke, z. B. Wein.\n\nAb 19.00 Uhr am 3. Dezember, ca. 40 Plätze.',
    );
  });

  it('does not touch existing line breaks or a final full stop', () => {
    expect(withSentenceBreaks('Erste Zeile.\nZweite Zeile.')).toBe('Erste Zeile.\nZweite Zeile.');
  });
});
