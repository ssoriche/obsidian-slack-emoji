/**
 * Parse a comma-separated alias list into normalized, de-duplicated aliases
 */
export function parseAliases(text: string): string[] {
    const aliases = text
        .split(',')
        .map((a) =>
            a
                .trim()
                .toLowerCase()
                .replace(/^:+|:+$/g, '')
        )
        .filter((a) => a.length > 0);
    return [...new Set(aliases)];
}
