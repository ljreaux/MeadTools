// Public backend origin, shared by both guideline editions and anonymous chat.
export const apiBaseUrl = (
  import.meta.env.VITE_MEADTOOLS_API_URL || "https://meadtools.com"
).replace(/\/$/, "");
