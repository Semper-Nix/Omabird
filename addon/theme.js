"use strict";

const REQUIRED = ["background", "dark_background", "lighter_background", "foreground",
  "dark_foreground", "bright_foreground", "muted", "selection", "accent"];

function validPalette(p) {
  return !!p && ["dark", "light"].includes(p.mode) &&
    REQUIRED.every(k => /^#[0-9a-f]{6}$/i.test(p[k] ?? ""));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// First candidate that is readable on bg, else black or white.
function readable(bg, ...candidates) {
  return candidates.find(c => contrast(bg, c) >= 4.5) ??
    (contrast(bg, "#000000") > contrast(bg, "#ffffff") ? "#000000" : "#ffffff");
}

function toTheme(p) {
  const text = readable(p.background, p.foreground, p.bright_foreground);
  const darkText = readable(p.dark_background, p.foreground, p.bright_foreground);
  const lightText = readable(p.lighter_background, p.foreground, p.bright_foreground);
  const accentText = readable(p.accent, p.background, p.bright_foreground);
  return {
    colors: {
      frame: p.dark_background,
      tab_background_text: darkText,
      tab_selected: p.background,
      tab_text: text,
      tab_line: p.accent,
      toolbar: p.background,
      toolbar_text: text,
      toolbar_field: p.lighter_background,
      toolbar_field_text: lightText,
      toolbar_field_border: p.muted,
      toolbar_field_focus: p.lighter_background,
      toolbar_field_text_focus: lightText,
      toolbar_field_border_focus: p.accent,
      toolbar_top_separator: p.muted,
      toolbar_bottom_separator: p.muted,
      icons: darkText,
      icons_attention: p.accent,
      popup: p.lighter_background,
      popup_text: lightText,
      popup_border: p.muted,
      popup_highlight: p.accent,
      popup_highlight_text: accentText,
      sidebar: p.dark_background,
      sidebar_text: darkText,
      sidebar_border: p.muted,
      sidebar_highlight: p.accent,
      sidebar_highlight_text: accentText,
      omarchy_base: p.background,
      omarchy_dark: p.dark_background,
      omarchy_light: p.lighter_background,
      omarchy_text: text,
      omarchy_muted: p.muted,
      omarchy_selection: p.selection,
      omarchy_accent: p.accent,
      omarchy_link: readable(p.background, p.accent, text),
      omarchy_accent_text: accentText,
    },
    properties: { color_scheme: p.mode, content_color_scheme: p.mode },
  };
}

function bodyCss(p) {
  const text = readable(p.background, p.foreground, p.bright_foreground);
  const link = readable(p.background, p.accent, text);
  const quote = readable(p.background, p.dark_foreground, text);
  return `:root { color-scheme: ${p.mode} !important; }
html, body { background-color: ${p.background} !important; color: ${text} !important; }
a:link { color: ${link} !important; }
blockquote { color: ${quote} !important; border-color: ${p.muted} !important; }`;
}
