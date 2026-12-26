import { Notice, PluginSettingTab, debounce } from 'obsidian';
import type { App, SettingDefinitionItem, SettingDefinitionRender } from 'obsidian';
import type SlackEmojiPlugin from './main';
import type { CustomEmojiMetadata, CustomEmoji } from './types/emoji';
import { ConfirmModal, EditAliasesModal } from './ui/modals';

const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,image/gif,image/svg+xml,image/webp';

/**
 * Settings tab for Slack Emoji plugin, built on the declarative settings API
 * (Obsidian 1.13+) so every setting is indexed by the settings search.
 */
export class SlackEmojiSettingTab extends PluginSettingTab {
    // Restart the watcher once the user stops typing a folder path
    private readonly restartWatcherDebounced = debounce(
        () => {
            if (!this.plugin.settings.enableCustomEmoji) return;
            void this.plugin.startCustomEmojiWatcher().then(() => {
                this.plugin.refreshOpenNotes();
                this.update();
            });
        },
        1000,
        true
    );

    constructor(
        app: App,
        private readonly plugin: SlackEmojiPlugin
    ) {
        super(app, plugin);
        this.icon = 'smile-plus';
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        const customEmojiEnabled = (): boolean => this.plugin.settings.enableCustomEmoji;
        // Row indexes passed to onDelete refer to the rows as displayed, not to later settings
        const galleryRows = [...this.plugin.settings.customEmojis];

        return [
            {
                type: 'group',
                heading: 'Features',
                items: [
                    {
                        name: 'Enable Unicode emoji',
                        desc: 'Render standard Unicode emoji using Emojibase data, for example :thumbsup: → 👍.',
                        control: { type: 'toggle', key: 'enableUnicodeEmoji' },
                    },
                    {
                        name: 'Enable custom emoji',
                        desc: 'Load custom emoji images from a folder and render them in notes.',
                        control: { type: 'toggle', key: 'enableCustomEmoji' },
                    },
                    {
                        name: 'Enable autocomplete',
                        desc: 'Show emoji suggestions while typing :shortcode.',
                        control: { type: 'toggle', key: 'enableAutocomplete' },
                    },
                    {
                        name: 'Autocomplete minimum characters',
                        desc: 'Characters to type after the colon before suggestions appear.',
                        control: {
                            type: 'number',
                            key: 'autocompleteMinChars',
                            min: 0,
                            step: 1,
                            defaultValue: 2,
                            disabled: () => !this.plugin.settings.enableAutocomplete,
                        },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'Custom emoji',
                visible: customEmojiEnabled,
                items: [
                    {
                        name: 'Custom emoji folder',
                        desc: 'Vault folder containing custom emoji images. It is created if it does not exist.',
                        control: {
                            type: 'text',
                            key: 'customEmojiFolder',
                            placeholder: `${this.app.vault.configDir}/emoji`,
                            validate: (value) =>
                                value.trim() ? undefined : 'Enter a folder path.',
                        },
                    },
                ],
            },
            {
                type: 'list',
                heading: 'Emoji gallery',
                visible: customEmojiEnabled,
                emptyState:
                    'No custom emoji yet. Upload an image or add files to the custom emoji folder.',
                addItem: {
                    name: 'Upload custom emoji',
                    action: () => {
                        this.showUploadDialog();
                    },
                },
                onDelete: (index) => {
                    const metadata = galleryRows[index];
                    if (metadata) this.confirmDelete(metadata.shortcode);
                },
                items: galleryRows.map((metadata) => this.emojiItem(metadata)),
            },
            {
                type: 'group',
                heading: 'Help',
                items: [
                    {
                        name: 'Using emoji in notes',
                        desc: 'Type :shortcode: to render an emoji, for example :thumbsup:. Aliases work too, so :+1: also renders 👍.',
                        searchable: false,
                    },
                    {
                        name: 'Custom emoji files',
                        desc: 'Supported formats are PNG, JPG, GIF, SVG and WebP. The filename becomes the shortcode, so logo.png is :logo:. Spaces and special characters become underscores.',
                        searchable: false,
                    },
                    {
                        name: 'Aliases',
                        desc: 'Use the pencil button on a gallery entry to edit its aliases. Unicode emoji aliases come from Emojibase and cannot be changed.',
                        searchable: false,
                    },
                ],
            },
        ];
    }

    async setControlValue(key: string, value: unknown): Promise<void> {
        const { settings } = this.plugin;

        switch (key) {
            case 'enableUnicodeEmoji':
                settings.enableUnicodeEmoji = value === true;
                await this.plugin.saveSettings();
                if (settings.enableUnicodeEmoji && this.plugin.emojiManager) {
                    await this.plugin.emojiManager.loadUnicodeEmojis();
                }
                break;

            case 'enableCustomEmoji':
                settings.enableCustomEmoji = value === true;
                await this.plugin.saveSettings();
                if (settings.enableCustomEmoji) {
                    await this.plugin.startCustomEmojiWatcher();
                    this.plugin.refreshOpenNotes();
                    // The gallery may have picked up files from disk
                    this.update();
                } else {
                    this.restartWatcherDebounced.cancel();
                    this.plugin.stopCustomEmojiWatcher();
                    this.plugin.refreshOpenNotes();
                    this.refreshDomState();
                }
                break;

            case 'enableAutocomplete':
                settings.enableAutocomplete = value === true;
                await this.plugin.saveSettings();
                this.refreshDomState();
                break;

            case 'autocompleteMinChars':
                if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
                    settings.autocompleteMinChars = value;
                    await this.plugin.saveSettings();
                }
                break;

            case 'customEmojiFolder':
                if (typeof value === 'string' && value.trim()) {
                    settings.customEmojiFolder = value.trim();
                    await this.plugin.saveSettings();
                    if (settings.enableCustomEmoji) this.restartWatcherDebounced();
                }
                break;
        }
    }

    /**
     * Gallery row for one custom emoji: preview, shortcode, filename and aliases
     */
    private emojiItem(metadata: CustomEmojiMetadata): SettingDefinitionRender {
        const name = `:${metadata.shortcode}:`;
        const desc = this.describeEmoji(metadata);

        return {
            id: metadata.shortcode,
            name,
            desc,
            aliases: [metadata.filename, ...metadata.aliases],
            render: (setting) => {
                setting.setName(name).setDesc(desc);

                const emoji = this.plugin.emojiManager?.findByShortcode(metadata.shortcode);
                if (emoji?.type === 'custom') {
                    const img = setting.nameEl.createEl('img', {
                        cls: 'emoji-preview emoji-gallery-preview',
                        attr: { src: emoji.data, alt: name },
                    });
                    setting.nameEl.prepend(img);
                }

                setting.addExtraButton((button) =>
                    button
                        .setIcon('pencil')
                        .setTooltip('Edit aliases')
                        .onClick(() => {
                            this.editAliases(metadata);
                        })
                );
            },
        };
    }

    private describeEmoji(metadata: CustomEmojiMetadata): string {
        if (metadata.aliases.length === 0) return metadata.filename;
        const aliases = metadata.aliases.map((a) => `:${a}:`).join(', ');
        return `${metadata.filename} · Aliases: ${aliases}`;
    }

    private editAliases(metadata: CustomEmojiMetadata): void {
        new EditAliasesModal(this.app, metadata.shortcode, metadata.aliases, async (aliases) => {
            metadata.aliases = aliases;
            await this.plugin.saveSettings();
            this.plugin.emojiManager?.updateCustomEmoji(metadata.shortcode, { aliases });
            new Notice('Aliases updated');
            this.update();
        }).open();
    }

    private confirmDelete(shortcode: string): void {
        new ConfirmModal(
            this.app,
            'Delete custom emoji',
            `Delete :${shortcode}:? This removes the image file from your vault.`,
            'Delete',
            () => this.deleteCustomEmoji(shortcode)
        ).open();
    }

    /**
     * Prompt for an image file and add it as a custom emoji
     */
    private showUploadDialog(): void {
        const input = createEl('input', { type: 'file', attr: { accept: ACCEPTED_IMAGE_TYPES } });
        input.addEventListener('change', () => {
            const file = input.files?.[0];
            if (file) void this.uploadCustomEmoji(file);
        });
        input.click();
    }

    private async uploadCustomEmoji(file: File): Promise<void> {
        try {
            const shortcode = filenameToShortcode(file.name);

            if (this.plugin.emojiManager?.findByShortcode(shortcode)) {
                new Notice(
                    `Emoji :${shortcode}: already exists. Rename the file or delete the existing emoji.`
                );
                return;
            }

            const arrayBuffer = await file.arrayBuffer();

            const folderPath = this.plugin.settings.customEmojiFolder;
            const filePath = `${folderPath}/${file.name}`;

            // Use the adapter: the default folder lives in the hidden config folder
            if (!(await this.app.vault.adapter.exists(folderPath))) {
                await this.app.vault.adapter.mkdir(folderPath);
            }
            // writeBinary overwrites; the file may exist before the watcher has registered it
            if (await this.app.vault.adapter.exists(filePath)) {
                new Notice(
                    `${file.name} already exists in the custom emoji folder. Rename the file or delete the existing one.`
                );
                return;
            }
            await this.app.vault.adapter.writeBinary(filePath, arrayBuffer);

            // Register right away; vault events are unreliable for hidden folders
            if (this.plugin.emojiManager && this.plugin.settings.enableCustomEmoji) {
                const blob = new Blob([arrayBuffer], {
                    type: file.type || 'application/octet-stream',
                });
                const emoji: CustomEmoji = {
                    type: 'custom',
                    shortcode,
                    filename: file.name,
                    filepath: filePath,
                    data: await blobToDataUrl(blob),
                    aliases: [],
                    addedDate: Date.now(),
                };
                this.plugin.emojiManager.addCustomEmoji(emoji);
            }

            this.plugin.settings.customEmojis.push({
                shortcode,
                filename: file.name,
                aliases: [],
                addedDate: Date.now(),
            });
            await this.plugin.saveSettings();

            new Notice(`Custom emoji :${shortcode}: added`);
            this.update();
        } catch (error) {
            console.error('Failed to upload custom emoji:', error);
            new Notice('Failed to upload custom emoji. See the developer console for details.');
        }
    }

    private async deleteCustomEmoji(shortcode: string): Promise<void> {
        try {
            const emoji = this.plugin.emojiManager?.findByShortcode(shortcode);
            if (emoji?.type === 'custom' && (await this.app.vault.adapter.exists(emoji.filepath))) {
                await this.app.vault.adapter.remove(emoji.filepath);
            }

            this.plugin.settings.customEmojis = this.plugin.settings.customEmojis.filter(
                (m) => m.shortcode !== shortcode
            );
            await this.plugin.saveSettings();
            this.plugin.emojiManager?.removeCustomEmoji(shortcode);

            new Notice(`Custom emoji :${shortcode}: deleted`);
            this.update();
        } catch (error) {
            console.error('Failed to delete custom emoji:', error);
            new Notice('Failed to delete custom emoji. See the developer console for details.');
        }
    }
}

/**
 * Convert an image filename to a shortcode
 */
export function filenameToShortcode(filename: string): string {
    const name = filename.replace(/\.[^.]+$/, '');
    return name.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
}

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            resolve(reader.result as string);
        };
        reader.onerror = () => {
            reject(reader.error ?? new Error('Failed to read file'));
        };
        reader.readAsDataURL(blob);
    });
}
