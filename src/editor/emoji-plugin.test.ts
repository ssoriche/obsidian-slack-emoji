import { describe, it, expect } from 'vitest';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { createEmojiEditorPlugin } from './emoji-plugin';
import { EmojiManager } from '../emoji-manager';

describe('createEmojiEditorPlugin', () => {
    it('should rebuild decorations when the editor is reconfigured', () => {
        const manager = new EmojiManager();
        manager.addCustomEmoji({
            type: 'custom',
            shortcode: 'logo',
            filename: 'logo.png',
            filepath: 'emoji/logo.png',
            data: 'data:image/png;base64,',
            aliases: [],
            addedDate: 0,
        });
        const plugin = createEmojiEditorPlugin(manager);
        const options = new Compartment();
        const view = new EditorView({
            state: EditorState.create({
                doc: 'text with :logo: in it',
                extensions: [plugin, options.of([])],
            }),
        });
        expect(view.plugin(plugin)?.decorations.size).toBe(1);

        manager.removeCustomEmoji('logo');
        view.dispatch({ effects: options.reconfigure(EditorState.tabSize.of(2)) });

        expect(view.plugin(plugin)?.decorations.size).toBe(0);
        view.destroy();
    });
});
