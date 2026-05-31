# Vysual

Vysual is a small embeddable code editor base inspired by Monaco's `create(container, options)` shape and CodeMirror's modular state/view approach. It is intentionally dependency-free for the first version, so it can be dropped into a browser, Electron app, IDE shell, or custom tool without a build step.

## Init Project

```bash
npm install vysual-editor
```

## Install

```bash
npm install vysual-editor
```

For local development in this workspace, import it directly:

```js
import { create } from "./src/index.js";
import "./src/vysual.css";
```

## Basic Usage

```html
<div id="editor" style="height: 420px"></div>
<link rel="stylesheet" href="./src/vysual.css" />
<script type="module">
  import { create, javascript } from "./src/index.js";

  const editor = create(document.querySelector("#editor"), {
    value: "function hello() {\n  console.log('Vysual');\n}\n",
    language: javascript(),
    theme: "vysual-dark",
    fontFamily: '"JetBrainsMono Nerd Font", "CaskaydiaCove Nerd Font", monospace',
    lineNumbers: true,
    minimap: true,
    minimapWidth: 160,
    allowFileDrop: true
  });

  editor.onDidChangeModelContent(({ value }) => {
    console.log(value);
  });

  editor.onDidDropFile(({ name }) => {
    console.log(`Opened ${name}`);
  });
</script>
```

## API

- `create(container, options)` mounts a new editor and returns a `VysualEditor`.
- `editor.getValue()` returns the document text.
- `editor.setValue(value)` replaces the document text.
- `editor.updateOptions(options)` updates runtime options such as theme, wrapping, and line numbers.
- `editor.onDidChangeModelContent(listener)` subscribes to text changes.
- `editor.onDidDropFile(listener)` subscribes to local files dropped onto the editor.
- `editor.getFileName()` returns the latest dropped file name, or `null`.
- `editor.addCommand(keybinding, handler)` registers commands like `Ctrl+S`.
- `editor.dispose()` removes listeners and DOM nodes.
- `registerLanguage(language)` adds a reusable language definition.
- `registerTheme(theme)` adds a reusable visual theme.
- `registerCompletionProvider(languageId, provider)` adds completion suggestions.

## Design Notes

Vysual starts with the embeddable core that most IDE integrations need first:

- deterministic editor creation inside any empty DOM element
- isolated document model and event emitter
- line numbers, active line, bracket guides, selection-friendly textarea input
- lightweight regex tokenization for early syntax highlighting
- pluggable language, theme, command, and completion registries
- drag and drop local files into the editor
- no web worker requirement in the base package

The next natural layers are a real parser pipeline, LSP transport, virtualized rendering for very large files, and framework wrappers for React/Vue/Svelte.

## Local Demo

Open `examples/basic/index.html` in a browser, or serve the folder with any static server.
