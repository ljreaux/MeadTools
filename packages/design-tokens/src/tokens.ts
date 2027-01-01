export const webColorChannels = {
  light: {
    background: "38, 54%, 56%",
    foreground: "0, 0%, 14%",
    card: "38, 54%, 56%",
    cardForeground: "0, 0%, 14%",
    popover: "38, 54%, 56%",
    popoverForeground: "0, 0%, 14%",
    primary: "222.2, 47.4%, 11.2%",
    primaryForeground: "36, 16%, 82%",
    secondary: "210, 40%, 96.1%",
    secondaryForeground: "222.2, 47.4%, 11.2%",
    muted: "210, 40%, 96.1%",
    mutedForeground: "215.4, 16.3%, 46.9%",
    accent: "210, 40%, 96.1%",
    accentForeground: "222.2, 47.4%, 11.2%",
    destructive: "0, 84.2%, 60.2%",
    destructiveForeground: "36, 16%, 82%",
    warning: "45, 100%, 50%",
    warningForeground: "36, 16%, 82%",
    border: "214.3, 31.8%, 91.4%",
    input: "214.3, 31.8%, 91.4%",
    ring: "0, 0%, 14%",
    chart1: "12, 76%, 61%",
    chart2: "173, 58%, 39%",
    chart3: "197, 37%, 24%",
    chart4: "43, 74%, 66%",
    chart5: "27, 87%, 67%"
  },
  dark: {
    background: "0, 0%, 14%",
    foreground: "36, 16%, 82%",
    card: "0, 0%, 14%",
    cardForeground: "36, 16%, 82%",
    popover: "0, 0%, 14%",
    popoverForeground: "36, 16%, 82%",
    primary: "36, 16%, 82%",
    primaryForeground: "222.2, 47.4%, 11.2%",
    secondary: "210, 13%, 35%",
    secondaryForeground: "36, 16%, 82%",
    muted: "210, 40%, 96.1%",
    mutedForeground: "215, 20.2%, 65.1%",
    accent: "210, 13%, 35%",
    accentForeground: "36, 16%, 82%",
    destructive: "0, 62.8%, 30.6%",
    destructiveForeground: "36, 16%, 82%",
    warning: "45, 90%, 40%",
    warningForeground: "36, 16%, 82%",
    border: "210, 13%, 35%",
    input: "210, 13%, 35%",
    ring: "212.7, 26.8%, 83.9%",
    chart1: "220, 70%, 50%",
    chart2: "160, 60%, 45%",
    chart3: "30, 80%, 55%",
    chart4: "280, 65%, 60%",
    chart5: "340, 75%, 55%"
  }
} as const;

export type ColorTheme = keyof typeof webColorChannels;

export function hslColor(channels: string) {
  return `hsl(${channels})`;
}

// Native screens draw text and controls straight on the theme background
// (honey in light mode), where several web channels fall below WCAG AA. These
// native-only values keep text at 4.5:1 and borders and status marks at 3:1.
// Placeholders (examples beside a visible label) stay at 3:1 so they read as
// hints rather than entered values. test/tokens.test.ts checks the ratios.
// Web CSS keeps the web channels.
const nativeContrastOverrides = {
  light: {
    textMuted: "215, 20%, 24%",
    placeholder: "30, 40%, 30%",
    border: "33, 35%, 28%",
    success: "142, 72%, 20%",
    warning: "30, 90%, 22%",
    error: "0, 80%, 24%"
  },
  dark: {
    textMuted: "215, 20.2%, 65.1%",
    placeholder: "215, 20.2%, 65.1%",
    border: "210, 13%, 50%",
    success: "142, 69%, 58%",
    warning: "45, 90%, 40%",
    error: "0, 90%, 70%"
  }
} as const satisfies Record<ColorTheme, Record<string, string>>;

function createSemanticTheme(theme: ColorTheme) {
  const colors = webColorChannels[theme];
  const native = nativeContrastOverrides[theme];

  return {
    background: hslColor(colors.background),
    surface: hslColor(colors.card),
    surfaceRaised: hslColor(colors.secondary),
    text: hslColor(colors.foreground),
    textMuted: hslColor(native.textMuted),
    placeholder: hslColor(native.placeholder),
    border: hslColor(native.border),
    accent: hslColor(colors.primary),
    onAccent: hslColor(colors.primaryForeground),
    success: hslColor(native.success),
    warning: hslColor(native.warning),
    error: hslColor(native.error)
  } as const;
}

export const colorThemes = {
  light: createSemanticTheme("light"),
  dark: createSemanticTheme("dark")
} as const;

export const brandColors = {
  honey: hslColor(webColorChannels.light.background),
  ink: hslColor(webColorChannels.dark.background),
  cream: hslColor(webColorChannels.dark.foreground)
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32
} as const;

export const baseRadiusRem = 0.5;

export const radii = {
  sm: baseRadiusRem * 16,
  md: 10,
  lg: 12,
  round: 999
} as const;

export const typography = {
  family: {
    brand: '"Libre Baskerville", serif',
    system:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  },
  size: {
    caption: 14,
    body: 16,
    action: 17,
    title: 28
  },
  weight: {
    regular: "400",
    medium: "500",
    bold: "700"
  }
} as const;

// Widest a column of content grows on a large window (tablets, resized
// windows). Forms and reading screens use `readable`; lists of cards use
// `wide`. Narrower windows use their full width.
export const layout = {
  contentWidth: {
    readable: 720,
    wide: 960
  }
} as const;

export const designTokens = {
  color: {
    brand: brandColors,
    theme: colorThemes,
    webChannels: webColorChannels
  },
  web: {
    radius: `${baseRadiusRem}rem`
  },
  spacing,
  radius: radii,
  typography,
  layout
} as const;

export type DesignTokens = typeof designTokens;
