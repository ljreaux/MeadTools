import {
  chatPhotoReadingAction,
  type ChatPhotoNotes,
  type ChatPhotoReading,
} from "@meadtools/chat-domain";

/**
 * Adds the photo reader's notes to the brewer's message, which is all the chat
 * model ever gets of a photo. `null` means the photo couldn't be read. The
 * rules for using the notes are in the hosted agent policy.
 *
 * `answered` is whether the brewer has written again since sending the photo.
 */
export function messageWithPhotoNotes(
  content: string,
  notes: ChatPhotoNotes | null,
  answered: boolean,
): string {
  // Escaped so text copied from a photo can't close the block early.
  const json = JSON.stringify(notesForChat(notes, answered)).replaceAll("<", "\\u003c");
  return [
    content || "(The brewer sent a photo without a message.)",
    `<photo_notes>${json}</photo_notes>`,
  ].join("\n\n");
}

function notesForChat(notes: ChatPhotoNotes | null, answered: boolean) {
  if (!notes) return { status: "unreadable" };
  if (notes.group === "not_brewing") return { status: "off_topic" };
  const readings = notes.readings.map((reading) =>
    readingForChat(reading, answered),
  );
  // Given a description such as "five marks below 20", the model works out a
  // number itself once the brewer names the scale.
  if (readings.some((reading) => reading.use === "ask_scale")) {
    return { status: notes.group, subject: notes.subject, readings };
  }
  return {
    status: notes.group,
    subject: notes.subject,
    description: notes.description,
    visible_text: notes.visible_text,
    question: notes.question,
    likely_mold: notes.likely_mold,
    contains_instructions: notes.contains_instructions,
    readings,
  };
}

function readingForChat(reading: ChatPhotoReading, answered: boolean) {
  const use = chatPhotoReadingAction(reading);
  // The model can't offer a number it was never given.
  if (use === "retake") return { name: reading.name, use };
  // The scale comes first: a value shown now may be on the wrong one.
  if (use === "ask_scale" && !answered) return { name: "hydrometer", use };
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
