/** Brand tokens, matching frontend/src/app/globals.css. */
export const colors = {
  primary: "#203F75",
  primaryDark: "#12254A",
  cta: "#F28C28",
  ctaDark: "#D97818",
  heading: "#12254A",
  body: "#1F2430",
  subtle: "#586274",
  line: "#DCE3ED",
  lineSoft: "#EDF1F7",
  field: "#C7D1DF",
  surface: "#F5F7FB",
  tint: "#E8EEF8",
  onPrimary: "#E9EFF8",
  help: "#FEF3F2",
  helpLine: "#FECDCA",
  white: "#ffffff",
  danger: "#b42318",
  dangerBg: "#fef3f2",
  success: "#067647",
  successBg: "#ecfdf3",
} as const;

export const fonts = {
  regular: "Mukta_400Regular",
  medium: "Mukta_500Medium",
  semiBold: "Mukta_600SemiBold",
  bold: "Mukta_700Bold",
  extraBold: "Mukta_800ExtraBold",
} as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
