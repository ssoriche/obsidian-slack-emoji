import { Modal, Setting } from 'obsidian';
import type { App } from 'obsidian';
import { parseAliases } from '../aliases';

/**
 * Modal for editing the aliases of a custom emoji
 */
export class EditAliasesModal extends Modal {
    private value: string;

    constructor(
        app: App,
        private readonly shortcode: string,
        aliases: string[],
        private readonly onSubmit: (aliases: string[]) => void | Promise<void>
    ) {
        super(app);
        this.value = aliases.join(', ');
    }

    onOpen(): void {
        this.setTitle(`Edit aliases for :${this.shortcode}:`);

        new Setting(this.contentEl)
            .setName('Aliases')
            .setDesc('Separate aliases with commas, for example: logo, brand, company')
            .addTextArea((text) => {
                text.setValue(this.value).onChange((value) => {
                    this.value = value;
                });
                text.inputEl.rows = 3;
                window.setTimeout(() => {
                    text.inputEl.focus();
                }, 0);
            });

        new Setting(this.contentEl)
            .addButton((button) =>
                button
                    .setButtonText('Save')
                    .setCta()
                    .onClick(async () => {
                        await this.onSubmit(parseAliases(this.value));
                        this.close();
                    })
            )
            .addButton((button) =>
                button.setButtonText('Cancel').onClick(() => {
                    this.close();
                })
            );
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

/**
 * Modal asking the user to confirm a destructive action
 */
export class ConfirmModal extends Modal {
    constructor(
        app: App,
        private readonly title: string,
        private readonly message: string,
        private readonly confirmText: string,
        private readonly onConfirm: () => void | Promise<void>
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle(this.title);
        this.contentEl.createEl('p', { text: this.message });

        new Setting(this.contentEl)
            .addButton((button) =>
                button
                    .setButtonText(this.confirmText)
                    .setDestructive()
                    .setCta()
                    .onClick(async () => {
                        this.close();
                        await this.onConfirm();
                    })
            )
            .addButton((button) =>
                button.setButtonText('Cancel').onClick(() => {
                    this.close();
                })
            );
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
