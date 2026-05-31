export interface VysualPosition {
  lineNumber: number;
  column: number;
  offset: number;
}

export interface VysualChangeEvent {
  value: string;
  previousValue: string;
  version: number;
  source: "api" | "user" | string;
}

export interface VysualDropFileEvent {
  file: File;
  name: string;
  size: number;
  type: string;
  value: string;
}

export interface VysualDisposable {
  dispose(): void;
}

export interface VysualTokenPattern {
  className: string;
  regex: RegExp;
}

export interface VysualLanguage {
  id: string;
  name?: string;
  lineComment?: string;
  brackets?: Array<[string, string]>;
  tokenPatterns?: VysualTokenPattern[];
}

export interface VysualTheme {
  id: string;
  colors: Record<string, string>;
}

export interface VysualCompletionItem {
  label: string;
  detail?: string;
  insertText?: string;
  kind?: string;
}

export interface VysualCompletionContext {
  value: string;
  position: VysualPosition;
  word: string;
}

export interface VysualCompletionProvider {
  provideCompletionItems(context: VysualCompletionContext): VysualCompletionItem[] | { items: VysualCompletionItem[] } | Promise<VysualCompletionItem[] | { items: VysualCompletionItem[] }>;
}

export interface VysualEditorOptions {
  value?: string;
  language?: string | VysualLanguage;
  theme?: string;
  fontFamily?: string;
  fontSize?: number;
  tabSize?: number;
  lineHeight?: number;
  lineNumbers?: boolean;
  wordWrap?: boolean;
  minimap?: boolean;
  minimapWidth?: number;
  readOnly?: boolean;
  placeholder?: string;
  allowFileDrop?: boolean;
}

export class VysualDocument {
  constructor(value?: string);
  readonly value: string;
  readonly version: number;
  readonly lines: string[];
  setValue(value: string, source?: string): void;
  onDidChange(listener: (event: VysualChangeEvent) => void): VysualDisposable;
  dispose(): void;
}

export class VysualEditor {
  constructor(container: HTMLElement, options?: VysualEditorOptions);
  getValue(): string;
  setValue(value: string): void;
  focus(): void;
  dispose(): void;
  onDidChangeModelContent(listener: (event: VysualChangeEvent) => void): VysualDisposable;
  onDidDropFile(listener: (event: VysualDropFileEvent) => void): VysualDisposable;
  getFileName(): string | null;
  addCommand(keybinding: string, handler: (editor: VysualEditor) => void): VysualDisposable;
  updateOptions(options: VysualEditorOptions): void;
  getCompletionItems(): Promise<VysualCompletionItem[]>;
  getPosition(): VysualPosition;
}

export function create(container: HTMLElement, options?: VysualEditorOptions): VysualEditor;
export function normalizeLineEndings(value: string): string;
export function registerLanguage(language: VysualLanguage): VysualDisposable;
export function getLanguage(language: string | VysualLanguage): VysualLanguage;
export function tokenizeLine(line: string, language: VysualLanguage): Array<{ value: string; className: string }>;
export function javascript(): VysualLanguage;
export function registerCompletionProvider(languageId: string, provider: VysualCompletionProvider): VysualDisposable;
export function getCompletions(languageId: string, context: VysualCompletionContext): Promise<VysualCompletionItem[]>;
export function registerTheme(theme: VysualTheme): VysualDisposable;
export function getTheme(themeId: string): VysualTheme;
export function applyTheme(root: HTMLElement, themeId: string): void;
