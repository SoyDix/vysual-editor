const languageRegistry = new Map();
const completionProviders = new Map();

export function registerLanguage(language) {
  if (!language?.id) {
    throw new TypeError("Vysual languages need an id.");
  }

  languageRegistry.set(language.id, {
    tokenPatterns: [],
    brackets: [
      ["{", "}"],
      ["[", "]"],
      ["(", ")"]
    ],
    ...language
  });

  return {
    dispose: () => languageRegistry.delete(language.id)
  };
}

export function getLanguage(language) {
  if (typeof language === "object" && language?.id) {
    registerLanguage(language);
    return languageRegistry.get(language.id);
  }

  return languageRegistry.get(language) ?? languageRegistry.get("plaintext");
}

export function tokenizeLine(line, language) {
  const tokens = [];
  const source = String(line ?? "");
  const patterns = language?.tokenPatterns ?? [];

  let index = 0;
  while (index < source.length) {
    let bestMatch = null;

    for (const pattern of patterns) {
      const regex = cloneStickyRegex(pattern.regex);
      regex.lastIndex = index;
      const match = regex.exec(source);
      if (match?.index === index) {
        const value = match[0];
        if (!bestMatch || value.length > bestMatch.value.length) {
          bestMatch = { value, className: pattern.className };
        }
      }
    }

    if (bestMatch?.value) {
      tokens.push(bestMatch);
      index += bestMatch.value.length;
    } else {
      tokens.push({ value: source[index], className: "vys-token-text" });
      index += 1;
    }
  }

  return mergeAdjacentTokens(tokens);
}

export function registerCompletionProvider(languageId, provider) {
  const providers = completionProviders.get(languageId) ?? new Set();
  providers.add(provider);
  completionProviders.set(languageId, providers);

  return {
    dispose: () => providers.delete(provider)
  };
}

export async function getCompletions(languageId, context) {
  const providers = completionProviders.get(languageId) ?? new Set();
  const results = [];

  for (const provider of providers) {
    const suggestions = await provider.provideCompletionItems(context);
    if (Array.isArray(suggestions)) {
      results.push(...suggestions);
    } else if (Array.isArray(suggestions?.items)) {
      results.push(...suggestions.items);
    }
  }

  return results;
}

function cloneStickyRegex(regex) {
  const flags = new Set(regex.flags.replace("g", "").replace("y", ""));
  flags.add("y");
  return new RegExp(regex.source, [...flags].join(""));
}

function mergeAdjacentTokens(tokens) {
  const merged = [];

  for (const token of tokens) {
    const previous = merged.at(-1);
    if (previous?.className === token.className) {
      previous.value += token.value;
    } else {
      merged.push({ ...token });
    }
  }

  return merged;
}

registerLanguage({
  id: "plaintext",
  name: "Plain Text",
  tokenPatterns: []
});

export function javascript() {
  return {
    id: "javascript",
    name: "JavaScript",
    lineComment: "//",
    tokenPatterns: [
      { className: "vys-token-comment", regex: /\/\/.*/ },
      { className: "vys-token-string", regex: /(["'`])(?:\\.|(?!\1).)*\1/ },
      { className: "vys-token-number", regex: /\b\d+(?:\.\d+)?\b/ },
        { className: "vys-token-builtin", regex: /\b(?:console|document|window|Math|JSON|Map|Set|Array|Promise)\b/ },
      { className: "vys-token-keyword", regex: /\b(?:await|async|break|case|catch|class|const|continue|default|do|else|export|extends|finally|for|from|function|if|import|in|let|new|return|switch|throw|try|typeof|var|while|yield)\b/ },
      { className: "vys-token-boolean", regex: /\b(?:true|false|null|undefined)\b/ },
      { className: "vys-token-function", regex: /\b[A-Za-z_$][\w$]*(?=\s*\()/ }
    ]
  };
}
