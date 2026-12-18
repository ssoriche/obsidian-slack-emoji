import type { EmojiSettings, CustomEmoji, CustomEmojiMetadata } from './types/emoji';
import { DEFAULT_SETTINGS } from './types/emoji';

/**
 * Default custom emoji folder inside the vault's config folder
 */
export function defaultEmojiFolder(configDir: string): string {
    return `${configDir}/emoji`;
}

/**
 * Validates and merges loaded settings with defaults
 * @param configDir The vault's config folder (Vault#configDir)
 */
export function validateSettings(loaded: Partial<EmojiSettings>, configDir: string): EmojiSettings {
    const folder = loaded.customEmojiFolder?.trim();
    return {
        ...DEFAULT_SETTINGS,
        ...loaded,
        customEmojiFolder:
            folder === undefined || folder === '' ? defaultEmojiFolder(configDir) : folder,
        // Copy so mutations never touch DEFAULT_SETTINGS
        customEmojis: [...(loaded.customEmojis ?? DEFAULT_SETTINGS.customEmojis)],
    };
}

/**
 * Find custom emoji loaded from disk that are missing metadata in settings.
 * Returns new CustomEmojiMetadata entries for untracked emoji.
 */
export function findMissingMetadata(
    loadedEmojis: CustomEmoji[],
    existingMetadata: CustomEmojiMetadata[]
): CustomEmojiMetadata[] {
    const tracked = new Set(existingMetadata.map((m) => m.shortcode));
    return loadedEmojis
        .filter((e) => !tracked.has(e.shortcode))
        .map((e) => ({
            shortcode: e.shortcode,
            filename: e.filename,
            aliases: e.aliases,
            addedDate: e.addedDate,
        }));
}
