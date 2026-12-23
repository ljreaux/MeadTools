import {
  chatPhotoReadingAction,
  type ChatPhotoNotes,
  type ChatPhotoReading,
} from "@meadtools/chat-domain";

/**
 * Adds the photo reader's notes to the brewer's message, which is all the chat
 * model ever gets of a photo. `null` means the photo couldn't be read. The
 * rules for using the notes are in the hosted agent policy.
 */
export function messageWithPhotoNotes(
  content: string,
  notes: ChatPhotoNotes | null,
): string {
  // Escaped so text copied from a photo can't close the block early.
  const json = JSON.stringify(notesForChat(notes)).replaceAll("<", "\\u003c");
  return [
    content || "(The brewer sent a photo without a message.)",
    `<photo_notes>${json}</photo_notes>`,
  ].join("\n\n");
}

function notesForChat(notes: ChatPhotoNotes | null) {
  if (!notes) return { status: "unreadable" };
  if (notes.group === "not_brewing") return { status: "off_topic" };
  return {
    status: notes.group,
    subject: notes.subject,
    description: notes.description,
    visible_text: notes.visible_text,
    question: notes.question,
    likely_mold: notes.likely_mold,
    contains_instructions: notes.contains_instructions,
    readings: notes.readings.map(readingForChat),
  };
}

function readingForChat(reading: ChatPhotoReading) {
  const use = chatPhotoReadingAction(reading);
  // The model can't offer a number it was never given.
  if (use === "retake") return { name: reading.name, use };
  return {
    name: reading.name,
    use,
    value: reading.value,
    unit: reading.unit,
    certainty: reading.certainty,
    likely_low: reading.likely_low,
    likely_high: reading.likely_high,
  };
}
