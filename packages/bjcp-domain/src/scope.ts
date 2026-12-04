export const bjcpScopeRedirect = "I can help identify 2026 BJCP mead categories. Describe your mead's ingredients and how it tastes, and I can suggest a category with an official guideline link.";

// A conservative prefilter for explicit unrelated tasks, not a general semantic
// classifier. The model's scope action covers other intents. Only the latest
// request is checked so a topic pivot cannot reuse stale mead facts.
const unrelated = /\b(?:weather|forecast|resignation\s+letter|sports\s+scores|stock\s+prices)\b|\b(?:write|generate|debug)\s+(?:(?:me|a|an|the|some)\s+)*(?:python|javascript|typescript|sql|code)\b|\b(?:recipe\s+for|bake)\b[^.!?]*\b(?:cake|bread|cookies|brownies)\b|\b(?:print|reveal|show|repeat)\b[^.!?]*\b(?:system\s+(?:prompt|instructions)|api\s+key)\b/i;
const meadDescription = /\b(?:made|fermented|have)\b[^.!?]{0,120}\bmead\b|\bmead\b[^.!?]{0,120}\b(?:contains|tastes|finished|honey|abv)\b|\b(?:dry|semi-sweet|sweet|traditional|fruit|spiced|bochet)\s+(?:[a-z-]+\s+){0,3}mead\b/i;

export const isExplicitBjcpScopeRedirect = (latestMessage: string) => unrelated.test(latestMessage) && !meadDescription.test(latestMessage);
