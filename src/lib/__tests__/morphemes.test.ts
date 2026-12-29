import { describe, expect, it } from 'vitest';
import { analyzeWordMorphemes } from '../morphemes';

describe('offline English morpheme analyzer', () => {
  it('breaks common prefixed/suffixed/root words accurately', () => {
    const transport = analyzeWordMorphemes('transport');
    expect(transport.hasMatch).toBe(true);
    expect(transport.parts.map((p) => p.text)).toEqual(['trans-', 'port']);

    const invisible = analyzeWordMorphemes('invisible');
    expect(invisible.hasMatch).toBe(true);
    expect(invisible.parts.map((p) => p.text)).toEqual(['in-', 'vis', '-ible']);

    const predictable = analyzeWordMorphemes('predictable');
    expect(predictable.hasMatch).toBe(true);
    expect(predictable.parts.map((p) => p.text)).toEqual(['pre-', 'dict', '-able']);

    const international = analyzeWordMorphemes('international');
    expect(international.hasMatch).toBe(true);
    expect(international.parts.map((p) => p.text)).toEqual(['inter-', 'nation', '-al']);

    const deforest = analyzeWordMorphemes('deforestation');
    expect(deforest.hasMatch).toBe(true);
    expect(deforest.parts[0].text).toBe('de-');
    expect(deforest.parts[deforest.parts.length - 1].text).toBe('-ation');
  });

  it('returns hasMatch: false for short or simple non-compound words', () => {
    expect(analyzeWordMorphemes('cat').hasMatch).toBe(false);
    expect(analyzeWordMorphemes('apple').hasMatch).toBe(false);
    expect(analyzeWordMorphemes('water').hasMatch).toBe(false);
  });
});
