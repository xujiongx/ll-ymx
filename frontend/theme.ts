import type { MantineThemeOverride } from "@mantine/core";

/** Brand-aligned scales (Mantine: index 0 = lightest, 9 = darkest). */
export const theme: MantineThemeOverride = {
  fontFamily: '"Noto Sans SC", sans-serif',
  headings: {
    fontFamily: '"Noto Serif SC", serif',
    fontWeight: "700",
  },
  primaryColor: "amber",
  defaultRadius: "sm",
  colors: {
    amber: [
      "#fff8eb",
      "#ffefcc",
      "#ffe0a3",
      "#ffd07a",
      "#f0b429",
      "#e07a2f",
      "#c45f1a",
      "#9a4a14",
      "#70360f",
      "#472309",
    ],
    slate: [
      "#f5f7fa",
      "#e8eef4",
      "#d7dde3",
      "#9eb0be",
      "#5c6872",
      "#3d4f5f",
      "#314354",
      "#24313d",
      "#1c2834",
      "#121a22",
    ],
  },
  components: {
    Button: {
      defaultProps: {
        radius: "sm",
      },
    },
    TextInput: {
      defaultProps: {
        radius: "sm",
      },
    },
    Textarea: {
      defaultProps: {
        radius: "sm",
      },
    },
  },
};