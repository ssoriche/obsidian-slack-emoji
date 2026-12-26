import { MarkdownView, Plugin } from 'obsidian';
import type { EmojiSettings } from './types/emoji';
import { validateSettings, findMissingMetadata } from './settings';
import { DEFAULT_SETTINGS } from './types/emoji';
import { EmojiManager } from './emoji-manager';
import { EmojiPostProcessor } from './reading/emoji-postprocessor';
import { createEmojiEditorPlugin } from './editor/emoji-plugin';
import { CustomEmojiWatcher } from './custom-emoji-watcher';
import { SlackEmojiSettingTab } from './settings-tab';
import { EmojiSuggester } from './editor/emoji-suggester';

/**
 * Main plugin class for Slack-style emoji support
 */
export default class SlackEmojiPlugin extends Plugin {
    settings: EmojiSettings = DEFAULT_SETTINGS;
    emojiManager: EmojiManager | null = null;
    emojiWatcher: CustomEmojiWatcher | null = null;
    emojiSuggester: EmojiSuggester | null = null;

    /**
     * Called when plugin is loaded
     */
    async onload(): Promise<void> {
        // Load settings
        await this.loadSettings();

        // Initialize emoji manager
        this.emojiManager = new EmojiManager();

        // Load Unicode emoji if enabled
        if (this.settings.enableUnicodeEmoji) {
            try {
                await this.emojiManager.loadUnicodeEmojis();
            } catch (error) {
                console.error('Failed to load Unicode emoji:', error);
            }
        }

        // Register markdown post-processor for reading mode
        const processor = new EmojiPostProcessor(this.emojiManager);
        this.registerMarkdownPostProcessor((element, context) => {
            processor.process(element, context);
        });

        // Register editor extension for live preview
        this.registerEditorExtension(createEmojiEditorPlugin(this.emojiManager));

        // Start file watcher for custom emoji (loads files from disk)
        if (this.settings.enableCustomEmoji) {
            await this.startCustomEmojiWatcher();
        }

        // Register autocomplete suggester; it checks enableAutocomplete on each trigger
        this.emojiSuggester = new EmojiSuggester(this.app, this.emojiManager, () => this.settings);
        this.registerEditorSuggest(this.emojiSuggester);

        // Add settings tab
        this.addSettingTab(new SlackEmojiSettingTab(this.app, this));
    }

    /**
     * Called when plugin is unloaded
     */
    onunload(): void {
        // Clean up file watcher
        this.stopCustomEmojiWatcher();

        // Editor extensions and suggesters are automatically disposed by Obsidian

        this.emojiSuggester = null;
        this.emojiManager = null;
    }

    /**
     * (Re)start the custom emoji watcher for the configured folder, then
     * reconcile settings metadata and saved aliases with what is on disk.
     */
    async startCustomEmojiWatcher(): Promise<void> {
        if (!this.emojiManager) return;
        this.stopCustomEmojiWatcher();

        const watcher = new CustomEmojiWatcher(
            this.app.vault,
            this.emojiManager,
            this.settings.customEmojiFolder
        );
        this.emojiWatcher = watcher;
        try {
            await watcher.start();
        } catch (error) {
            console.error('Failed to start custom emoji watcher:', error);
        }

        // Stopped or replaced while loading
        if (this.emojiWatcher !== watcher) return;

        // Sync metadata for any on-disk emoji missing from settings
        await this.syncCustomEmojiMetadata();

        // Apply saved aliases from settings
        this.loadCustomEmojisFromSettings();
    }

    /**
     * Stop the custom emoji watcher and unload the custom emoji it loaded
     */
    stopCustomEmojiWatcher(): void {
        this.emojiWatcher?.stop();
        this.emojiWatcher = null;

        if (this.emojiManager) {
            for (const emoji of this.emojiManager.getCustomEmojis()) {
                this.emojiManager.removeCustomEmoji(emoji.shortcode);
            }
        }
    }

    /**
     * Re-render open notes after the set of available emoji changes
     */
    refreshOpenNotes(): void {
        // Live preview: rebuilds decorations, see EmojiEditorPlugin.update
        this.app.workspace.updateOptions();

        // Reading mode: rerun the post-processor
        for (const { view } of this.app.workspace.getLeavesOfType('markdown')) {
            if (view instanceof MarkdownView) view.previewMode.rerender(true);
        }
    }

    /**
     * Sync metadata for on-disk custom emoji that are missing from settings.
     * Called after watcher startup and watcher restart from settings tab.
     */
    async syncCustomEmojiMetadata(): Promise<void> {
        if (!this.emojiManager) return;
        const missing = findMissingMetadata(
            this.emojiManager.getCustomEmojis(),
            this.settings.customEmojis
        );
        if (missing.length > 0) {
            this.settings.customEmojis.push(...missing);
            await this.saveSettings();
        }
    }

    /**
     * Load custom emoji aliases from settings
     * The watcher loads the images, this just adds the alias information
     */
    private loadCustomEmojisFromSettings(): void {
        if (!this.emojiManager) return;

        for (const metadata of this.settings.customEmojis) {
            const emoji = this.emojiManager.findByShortcode(metadata.shortcode);
            if (emoji?.type === 'custom') {
                // Update with aliases from settings
                this.emojiManager.updateCustomEmoji(metadata.shortcode, {
                    aliases: metadata.aliases,
                });
            }
        }
    }

    /**
     * Load settings from disk
     */
    async loadSettings(): Promise<void> {
        const loaded = (await this.loadData()) as Partial<EmojiSettings> | null;
        this.settings = validateSettings(loaded ?? {}, this.app.vault.configDir);
    }

    /**
     * Save settings to disk
     */
    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
    }
}
