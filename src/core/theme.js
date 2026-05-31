const themeRegistry = new Map();

export function registerTheme(theme) {
  if (!theme?.id) {
    throw new TypeError("Vysual themes need an id.");
  }

  themeRegistry.set(theme.id, theme);
  return {
    dispose: () => themeRegistry.delete(theme.id)
  };
}

export function getTheme(themeId) {
  return themeRegistry.get(themeId) ?? themeRegistry.get("vysual-dark");
}

export function applyTheme(root, themeId) {
  const theme = getTheme(themeId);
  if (!theme) return;

  root.dataset.vysualTheme = theme.id;
  for (const [name, value] of Object.entries(theme.colors ?? {})) {
    root.style.setProperty(`--vys-${name}`, value);
  }
}

registerTheme({
  id: "vysual-dark",
  colors: {
    "background": "#141517",
    "foreground": "#f2f4f8",
    "muted": "#8e96a3",
    "gutter": "#18191c",
    "gutter-foreground": "#6f7785",
    "active-line": "rgba(255, 255, 255, 0.055)",
    "active-line-border": "#0a84ff",
    "selection": "rgba(10, 132, 255, 0.34)",
    "border": "#2b2f36",
    "keyword": "#69b7ff",
    "string": "#8fe6a2",
    "number": "#ffd08a",
    "comment": "#7d8592",
    "function": "#f3d38b",
    "boolean": "#ff9bde",
    "shadow": "rgba(0, 0, 0, 0.42)",
    "surface": "#1b1d21"
  }
});

registerTheme({
  id: "vysual-light",
  colors: {
    "background": "#fbfbfd",
    "foreground": "#1d1d20",
    "muted": "#68707c",
    "gutter": "#f4f5f7",
    "gutter-foreground": "#8a929d",
    "active-line": "rgba(0, 0, 0, 0.045)",
    "active-line-border": "#007aff",
    "selection": "rgba(0, 122, 255, 0.18)",
    "border": "#d9dde4",
    "keyword": "#005ecb",
    "string": "#14743a",
    "number": "#9a5f00",
    "comment": "#737b87",
    "function": "#6e43c8",
    "boolean": "#b12aa0",
    "shadow": "rgba(0, 0, 0, 0.12)",
    "surface": "#ffffff"
  }
});
