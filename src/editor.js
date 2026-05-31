import { VysualDocument } from "./core/document.js";
import { Emitter } from "./core/emitter.js";
import { applyTheme } from "./core/theme.js";
import { getCompletions, getLanguage, tokenizeLine, registerLanguage, registerCompletionProvider, javascript } from "./core/language.js";

const defaultOptions = {
  value: "",
  language: "plaintext",
  theme: "vysual-dark",
  fontFamily: "\"JetBrainsMono Nerd Font\", \"CaskaydiaCove Nerd Font\", \"CaskaydiaMono Nerd Font\", \"FiraCode Nerd Font\", \"Hack Nerd Font\", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", monospace",
  fontSize: 14,
  tabSize: 2,
  lineHeight: 1.55,
  lineNumbers: true,
  wordWrap: false,
  minimap: false,
  minimapWidth: 160,
  readOnly: false,
  placeholder: "",
  allowFileDrop: true
};

export class VysualEditor {
  #container;
  #options;
  #document;
  #language;
  #root;
  #gutter;
  #highlight;
  #textarea;
  #minimap;
  #minimapContent;
  #minimapViewport;
  #statusBar;
  #statusBarLanguage;
  #statusBarPosition;
  #completion;
  #completionVisible = false;
  #completionItems = [];
  #completionIndex = 0;
  #completionProviderDispose = null;
  #saveEmitter = new Emitter();
  #isDraggingMinimap = false;
  #renderFrame = 0;
  #fileName = null;
  #fileDropEmitter = new Emitter();
  #abortController = new AbortController();
  #subscriptions = [];
  #commands = new Map();

  constructor(container, options = {}) {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError("Vysual.create expects an HTMLElement container.");
    }

    this.#container = container;
    this.#options = { ...defaultOptions, ...options };
    this.#document = new VysualDocument(this.#options.value);
    this.#language = getLanguage(this.#options.language);
    this.#root = document.createElement("div");
    this.#gutter = document.createElement("div");
    this.#highlight = document.createElement("pre");
    this.#textarea = document.createElement("textarea");
    this.#minimap = document.createElement("div");
    this.#minimapContent = document.createElement("div");
    this.#minimapViewport = document.createElement("div");
    this.#statusBar = document.createElement("div");
    this.#statusBarLanguage = document.createElement("div");
    this.#statusBarPosition = document.createElement("div");

    this.#mount();
    this.#render();
  }

  getValue() {
    return this.#document.value;
  }

  setValue(value) {
    this.#document.setValue(value, "api");
  }

  focus() {
    this.#textarea.focus();
  }

  dispose() {
    for (const subscription of this.#subscriptions) {
      subscription.dispose?.();
    }
    this.#subscriptions = [];
    this.#abortController.abort();
    cancelAnimationFrame(this.#renderFrame);
    this.#document.dispose();
    this.#fileDropEmitter.dispose();
    this.#root.remove();
  }

  onDidChangeModelContent(listener) {
    return this.#document.onDidChange(listener);
  }

  onDidDropFile(listener) {
    return this.#fileDropEmitter.event(listener);
  }

  getFileName() {
    return this.#fileName;
  }

  addCommand(keybinding, handler) {
    const normalized = normalizeKeybinding(keybinding);
    this.#commands.set(normalized, handler);

    return {
      dispose: () => this.#commands.delete(normalized)
    };
  }

  updateOptions(options = {}) {
    this.#options = { ...this.#options, ...options };
    if (options.language) {
      this.#language = getLanguage(options.language);
    }
    this.#applyOptions();
    this.#render();
  }

  async getCompletionItems() {
    const position = this.getPosition();
    return getCompletions(this.#language.id, {
      value: this.getValue(),
      position,
      word: this.#getWordBeforeCursor()
    });
  }

  getPosition() {
    const offset = this.#textarea.selectionStart ?? 0;
    const beforeCursor = this.getValue().slice(0, offset).split("\n");

    return {
      lineNumber: beforeCursor.length,
      column: beforeCursor.at(-1).length + 1,
      offset
    };
  }

  #mount() {
    this.#container.innerHTML = "";
    this.#root.className = "vysual";
    this.#gutter.className = "vysual__gutter";
    this.#highlight.className = "vysual__highlight";
    this.#textarea.className = "vysual__input";
    this.#minimap.className = "vysual__minimap";
    this.#minimapContent.className = "vysual__minimap-content";
    this.#minimapViewport.className = "vysual__minimap-viewport";
    this.#textarea.spellcheck = false;
    this.#textarea.autocapitalize = "off";
    this.#textarea.autocomplete = "off";
    this.#textarea.autocorrect = "off";
    this.#textarea.placeholder = this.#options.placeholder;
    this.#minimap.append(this.#minimapContent, this.#minimapViewport);
    this.#statusBar.className = "vysual__statusbar";
    this.#statusBarLanguage.className = "vysual__statusbar-item";
    this.#statusBarPosition.className = "vysual__statusbar-item";
    this.#statusBar.append(this.#statusBarLanguage, this.#statusBarPosition);

    this.#completion = document.createElement("div");
    this.#completion.className = "vysual__completion";
    this.#completion.style.display = "none";
    this.#root.append(this.#completion);

    const viewport = document.createElement("div");
    viewport.className = "vysual__viewport";
    viewport.append(this.#gutter, this.#highlight, this.#textarea);
    this.#root.append(viewport, this.#minimap, this.#statusBar);
    this.#container.append(this.#root);

    this.#subscriptions.push(this.#document.onDidChange(({ value }) => {
      if (this.#textarea.value !== value) {
        this.#textarea.value = value;
      }
      this.#render();
    }));

    this.#textarea.addEventListener("input", () => {
      this.#document.setValue(this.#textarea.value, "user");
      this.#updateActiveLine();
      this.#maybeShowCompletions();
    });
    this.#textarea.addEventListener("mouseup", () => this.#updateSelectionHighlight());
    this.#textarea.addEventListener("select", () => this.#updateSelectionHighlight());
    this.#textarea.addEventListener("scroll", () => this.#syncScroll());
    this.#textarea.addEventListener("keydown", (event) => this.#handleKeydown(event));
    this.#textarea.addEventListener("click", () => this.#updateActiveLine());
    this.#textarea.addEventListener("keyup", () => this.#updateActiveLine());
    this.#minimap.addEventListener("pointerdown", (event) => this.#handleMinimapPointerDown(event));
    window.addEventListener("pointermove", (event) => this.#handleMinimapPointerMove(event), {
      signal: this.#abortController.signal
    });
    window.addEventListener("pointerup", () => this.#handleMinimapPointerUp(), {
      signal: this.#abortController.signal
    });
    this.#root.addEventListener("dragenter", (event) => this.#handleDragEnter(event));
    this.#root.addEventListener("dragover", (event) => this.#handleDragOver(event));
    this.#root.addEventListener("dragleave", (event) => this.#handleDragLeave(event));
    this.#root.addEventListener("drop", (event) => this.#handleDrop(event));

    this.#textarea.value = this.#document.value;
    // Load persisted last session (if any)
    try {
      const persisted = localStorage.getItem(`vysual:${this.#fileName ?? 'last'}`);
      if (persisted) {
        this.#document.setValue(persisted, 'persist');
        this.#textarea.value = this.#document.value;
      }
    } catch (e) {}

    this.#applyOptions();

    // Register default commands
    this.addCommand('Ctrl+M', () => {
      this.updateOptions({ minimap: !this.#options.minimap });
    });

    this.addCommand('Ctrl+S', () => this.save());

    // Register simple word-based completion provider for current language
    this.#registerWordCompletionProvider();
  }

  #applyOptions() {
    applyTheme(this.#root, this.#options.theme);
    const lineHeightPx = Math.round(this.#options.fontSize * this.#options.lineHeight * 100) / 100;
    this.#root.style.setProperty("--vys-font-family", this.#options.fontFamily);
    this.#root.style.setProperty("--vys-font-size", `${this.#options.fontSize}px`);
    this.#root.style.setProperty("--vys-line-height", `${lineHeightPx}px`);
    this.#root.style.setProperty("--vys-tab-size", String(this.#options.tabSize));
    this.#root.style.setProperty("--vys-minimap-width", `${this.#options.minimapWidth}px`);
    this.#root.classList.toggle("vysual--wrap", Boolean(this.#options.wordWrap));
    this.#root.classList.toggle("vysual--no-line-numbers", !this.#options.lineNumbers);
    this.#root.classList.toggle("vysual--minimap", Boolean(this.#options.minimap));
    this.#root.classList.toggle("vysual--drop-enabled", Boolean(this.#options.allowFileDrop));
    this.#textarea.readOnly = Boolean(this.#options.readOnly);

    // Ensure requested language is registered (try builtins) and update language object
    if (typeof this.#options.language === "string") {
      const lang = getLanguage(this.#options.language);
      if (!lang || lang.id === "plaintext") {
        try {
          // register JavaScript builtin as a fallback for common cases
          registerLanguage(javascript());
        } catch (e) {
          // ignore if already registered
        }
        this.#language = getLanguage(this.#options.language);
      }
    }
    // re-register completion provider for new language
    try {
      if (this.#completionProviderDispose?.dispose) {
        this.#completionProviderDispose.dispose();
      }
    } catch (e) {}
    this.#registerWordCompletionProvider();
  }

  #render() {
    cancelAnimationFrame(this.#renderFrame);
    const lines = this.#document.lines;
    const digits = String(lines.length).length;
    this.#gutter.style.setProperty("--vys-gutter-digits", String(digits));
    this.#gutter.innerHTML = lines.map((_, index) => (
      `<div class="vysual__line-number" data-line="${index + 1}">${index + 1}</div>`
    )).join("");
    this.#highlight.innerHTML = lines.map((line, index) => (
      `<div class="vysual__line" data-line="${index + 1}">${renderTokens(tokenizeLine(line, this.#language)) || "&nbsp;"}</div>`
    )).join("");
    this.#minimapContent.innerHTML = lines.map((line) => (
      `<div class="vysual__minimap-line">${escapeHtml(line) || "&nbsp;"}</div>`
    )).join("");
    this.#renderFrame = requestAnimationFrame(() => {
      this.#syncScroll();
      this.#updateActiveLine();
      this.#updateMinimapViewport();
    });
  }

  #syncScroll() {
    this.#highlight.scrollTop = this.#textarea.scrollTop;
    this.#highlight.scrollLeft = this.#textarea.scrollLeft;
    this.#gutter.scrollTop = this.#textarea.scrollTop;
    this.#updateMinimapViewport();
  }

  #updateMinimapViewport() {
    if (!this.#options.minimap) return;

    const scrollHeight = Math.max(this.#textarea.scrollHeight, 1);
    const visibleRatio = Math.min(1, this.#textarea.clientHeight / scrollHeight);
    const scrollRatio = this.#textarea.scrollTop / Math.max(1, scrollHeight - this.#textarea.clientHeight);
    const minimapHeight = Math.max(this.#minimap.clientHeight, 1);
    const viewportHeight = Math.max(28, minimapHeight * visibleRatio);
    const maxTop = Math.max(0, minimapHeight - viewportHeight);

    this.#minimapViewport.style.height = `${viewportHeight}px`;
    this.#minimapViewport.style.transform = `translateY(${maxTop * scrollRatio}px)`;
    this.#minimapContent.style.transform = `translateY(${-maxTop * scrollRatio * 0.12}px)`;
  }

  #handleKeydown(event) {
    const command = this.#commands.get(eventToKeybinding(event));
    if (command) {
      event.preventDefault();
      command(this);
      return;
    }

    // Completion navigation
    if (this.#completionVisible) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.#completionIndex = Math.min(this.#completionItems.length - 1, this.#completionIndex + 1);
        Array.from(this.#completion.children).forEach((c, i) => c.classList.toggle('is-active', i === this.#completionIndex));
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.#completionIndex = Math.max(0, this.#completionIndex - 1);
        Array.from(this.#completion.children).forEach((c, i) => c.classList.toggle('is-active', i === this.#completionIndex));
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        this.#acceptCompletion(this.#completionIndex);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.#hideCompletion();
        return;
      }
    }

    if (event.key === "Tab" && !this.#options.readOnly) {
      event.preventDefault();
      this.#insertAtSelection(" ".repeat(this.#options.tabSize));
    }
  }

  #handleDragEnter(event) {
    if (!this.#isFileDrag(event)) return;
    event.preventDefault();
    this.#root.classList.add("is-dragging-file");
  }

  #handleMinimapPointerDown(event) {
    if (!this.#options.minimap) return;
    event.preventDefault();
    this.#isDraggingMinimap = true;
    this.#minimap.setPointerCapture?.(event.pointerId);
    this.#scrollFromMinimapPointer(event);
    this.focus();
  }

  #handleMinimapPointerMove(event) {
    if (!this.#isDraggingMinimap) return;
    event.preventDefault();
    this.#scrollFromMinimapPointer(event);
  }

  #handleMinimapPointerUp() {
    this.#isDraggingMinimap = false;
  }

  #scrollFromMinimapPointer(event) {
    const rect = this.#minimap.getBoundingClientRect();
    const ratio = clamp((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const target = ratio * Math.max(0, this.#textarea.scrollHeight - this.#textarea.clientHeight);
    this.#textarea.scrollTop = target;
    this.#syncScroll();
  }

  #handleDragOver(event) {
    if (!this.#isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    this.#root.classList.add("is-dragging-file");
  }

  #handleDragLeave(event) {
    if (this.#root.contains(event.relatedTarget)) return;
    this.#root.classList.remove("is-dragging-file");
  }

  async #handleDrop(event) {
    if (!this.#options.allowFileDrop || !event.dataTransfer?.files?.length) return;
    event.preventDefault();
    this.#root.classList.remove("is-dragging-file");

    const file = event.dataTransfer.files[0];
    const text = await file.text();
    this.#fileName = file.name;
    this.#document.setValue(text, "file-drop");
    this.#fileDropEmitter.emit({
      file,
      name: file.name,
      size: file.size,
      type: file.type,
      value: this.#document.value
    });
    this.focus();
  }

  #insertAtSelection(text) {
    const start = this.#textarea.selectionStart;
    const end = this.#textarea.selectionEnd;
    const value = this.#textarea.value;
    const nextValue = `${value.slice(0, start)}${text}${value.slice(end)}`;
    this.#document.setValue(nextValue, "user");
    this.#textarea.selectionStart = this.#textarea.selectionEnd = start + text.length;
  }

  save() {
    const key = `vysual:${this.#fileName ?? 'last'}`;
    try {
      localStorage.setItem(key, this.getValue());
      this.#saveEmitter.emit({ key, value: this.getValue(), fileName: this.#fileName });
    } catch (e) {
      // ignore
    }
  }

  onDidSave(listener) {
    return this.#saveEmitter.event(listener);
  }

  #registerWordCompletionProvider() {
    try {
      if (!this.#language?.id) return;

      const provider = {
        provideCompletionItems: (context) => {
          const words = new Set((this.getValue().match(/\b[A-Za-z_][\w$]*\b/g) || []));
          const current = context.word ?? "";
          const suggestions = Array.from(words).filter((w) => w !== current && w.startsWith(current)).slice(0, 100);
          return suggestions;
        }
      };

      this.#completionProviderDispose = registerCompletionProvider(this.#language.id, provider);
    } catch (e) {
      // ignore
    }
  }

  async #maybeShowCompletions() {
    const word = this.#getWordBeforeCursor();
    if (!word || word.length < 2) {
      this.#hideCompletion();
      return;
    }

    const items = await this.getCompletionItems();
    if (!items || !items.length) {
      this.#hideCompletion();
      return;
    }

    const suggestions = items.map((s) => typeof s === 'string' ? s : (s.label ?? s));
    this.#showCompletion(suggestions.slice(0, 50));
  }

  #showCompletion(items) {
    this.#completionItems = items;
    this.#completionIndex = 0;
    this.#completion.innerHTML = '';
    for (let i = 0; i < items.length; i++) {
      const el = document.createElement('div');
      el.className = 'vysual__completion-item' + (i === 0 ? ' is-active' : '');
      el.textContent = items[i];
      el.addEventListener('mousedown', (ev) => {
        ev.preventDefault();
        this.#acceptCompletion(i);
      });
      this.#completion.append(el);
    }

    // Position the widget near active line and column (approximate)
    const pos = this.getPosition();
    const lineNode = this.#highlight.querySelector(`.vysual__line[data-line="${pos.lineNumber}"]`);
    const rootRect = this.#root.getBoundingClientRect();
    if (lineNode) {
      const lineRect = lineNode.getBoundingClientRect();
      const fontSize = parseFloat(getComputedStyle(this.#root).fontSize) || 14;
      const charWidth = fontSize * 0.62;
      const left = (lineRect.left - rootRect.left) + (pos.column - 1) * charWidth + 8;
      const top = (lineRect.bottom - rootRect.top) + 6;
      this.#completion.style.left = `${Math.max(8, left)}px`;
      this.#completion.style.top = `${top}px`;
    } else {
      this.#completion.style.left = '12px';
      this.#completion.style.top = '12px';
    }

    this.#completion.style.display = 'block';
    this.#completionVisible = true;
  }

  #hideCompletion() {
    this.#completion.style.display = 'none';
    this.#completionVisible = false;
    this.#completionItems = [];
    this.#completionIndex = 0;
  }

  #acceptCompletion(index) {
    const text = this.#completionItems[index];
    if (!text) return;
    // Replace current word before cursor
    const start = this.#textarea.selectionStart ?? 0;
    const before = this.getValue().slice(0, start);
    const match = before.match(/[A-Za-z_$][\w$]*$/);
    const wordStart = match ? start - match[0].length : start;
    const end = this.#textarea.selectionEnd ?? start;
    const newValue = this.getValue().slice(0, wordStart) + text + this.getValue().slice(end);
    this.#document.setValue(newValue, 'completion');
    const cursor = wordStart + text.length;
    this.#textarea.selectionStart = this.#textarea.selectionEnd = cursor;
    this.#hideCompletion();
    this.#updateActiveLine();
    this.focus();
  }

  #updateActiveLine() {
    const { lineNumber, column } = this.getPosition();

    for (const node of this.#gutter.children) {
      node.classList.toggle("is-active", Number(node.dataset.line) === lineNumber);
    }

    for (const node of this.#highlight.children) {
      node.classList.toggle("is-active", Number(node.dataset.line) === lineNumber);
    }

    this.#updateStatusBar(lineNumber, column);
    this.#updateSelectionHighlight();
  }

  #updateSelectionHighlight() {
    const start = this.#textarea.selectionStart ?? 0;
    const end = this.#textarea.selectionEnd ?? 0;
    const beforeStart = this.getValue().slice(0, start).split("\n");
    const beforeEnd = this.getValue().slice(0, end).split("\n");
    const startLine = Math.max(1, beforeStart.length);
    const endLine = Math.max(1, beforeEnd.length);

    for (const node of this.#highlight.children) {
      const line = Number(node.dataset.line);
      node.classList.toggle("is-selected", line >= startLine && line <= endLine && start !== end);
    }
  }

  #updateStatusBar(lineNumber, column) {
    // If language not registered, try to infer from filename extension
    let langName = this.#language?.name ?? "Plain Text";
    if ((this.#language?.id === "plaintext" || !this.#language) && this.#fileName) {
      const m = /\.([^.]+)$/.exec(this.#fileName);
      if (m) {
        const ext = m[1].toLowerCase();
        if (ext === "js") {
          try { registerLanguage(javascript()); } catch (e) {}
          this.#language = getLanguage("javascript");
          langName = this.#language?.name ?? langName;
        }
      }
    }

    this.#statusBarLanguage.textContent = langName;
    this.#statusBarPosition.textContent = `Line ${lineNumber}, Column ${column}`;
  }

  #getWordBeforeCursor() {
    const offset = this.#textarea.selectionStart ?? 0;
    const match = this.getValue().slice(0, offset).match(/[A-Za-z_$][\w$]*$/);
    return match?.[0] ?? "";
  }

  #isFileDrag(event) {
    return Boolean(
      this.#options.allowFileDrop
      && event.dataTransfer
      && [...event.dataTransfer.types].includes("Files")
    );
  }
}

export function create(container, options) {
  return new VysualEditor(container, options);
}

function renderTokens(tokens) {
  return tokens.map((token) => (
    `<span class="${token.className}">${escapeHtml(token.value)}</span>`
  )).join("");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeKeybinding(keybinding) {
  return String(keybinding)
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace("cmd", "meta")
    .replace("command", "meta")
    .split("+")
    .sort(sortKeyParts)
    .join("+");
}

function eventToKeybinding(event) {
  const parts = [];
  if (event.ctrlKey) parts.push("ctrl");
  if (event.metaKey) parts.push("meta");
  if (event.altKey) parts.push("alt");
  if (event.shiftKey) parts.push("shift");
  parts.push(event.key.toLowerCase());
  return parts.sort(sortKeyParts).join("+");
}

function sortKeyParts(a, b) {
  const order = ["ctrl", "meta", "alt", "shift"];
  const left = order.includes(a) ? order.indexOf(a) : order.length;
  const right = order.includes(b) ? order.indexOf(b) : order.length;
  return left - right || a.localeCompare(b);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
