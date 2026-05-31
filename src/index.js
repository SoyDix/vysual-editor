export { create, VysualEditor } from "./editor.js";
export { VysualDocument, normalizeLineEndings } from "./core/document.js";
export {
  getCompletions,
  getLanguage,
  javascript,
  registerCompletionProvider,
  registerLanguage,
  tokenizeLine
} from "./core/language.js";
export { applyTheme, getTheme, registerTheme } from "./core/theme.js";
