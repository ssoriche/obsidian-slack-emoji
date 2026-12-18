import { describe, it, expect } from 'vitest';
import { parseAliases } from './aliases';

describe('parseAliases', () => {
    it('should split on commas and trim whitespace', () => {
        expect(parseAliases(' logo ,brand,  company ')).toEqual(['logo', 'brand', 'company']);
    });

    it('should lowercase aliases', () => {
        expect(parseAliases('Logo, BRAND')).toEqual(['logo', 'brand']);
    });

    it('should strip surrounding colons', () => {
        expect(parseAliases(':logo:, ::brand')).toEqual(['logo', 'brand']);
    });

    it('should drop empty entries and duplicates', () => {
        expect(parseAliases('logo,, ,logo, Logo')).toEqual(['logo']);
    });

    it('should return an empty list for blank input', () => {
        expect(parseAliases('   ')).toEqual([]);
    });
});
