import type { Note } from "../store";

export const lessons = [
  {
    name: "Drums",
    title: "Place a kick",
    text: "A kick is the deep thump in a beat. The blue squares already make sounds. Add one of your own.",
    task: "Tap the outlined square on the Kick row.",
    result:
      "That’s your first beat! In a band, you make one part. Three other players add theirs at different times.",
  },
  {
    name: "Bars",
    title: "Count four beats",
    text: "Count 1, 2, 3, 4 with the music. That’s one bar. Each beat has four squares, so one bar has 16 squares.",
    task: "Select Bar 2. Press Play and watch the song move into Bar 3.",
    result:
      "That’s the boundary between two bars. After Bar 4, the song returns to Bar 1.",
  },
  {
    name: "Loop",
    title: "Repeat one bar",
    text: "Looping plays one bar over and over. Try it while you change a few squares and listen for the difference.",
    task: "Turn on Loop this bar and play until the playhead wraps around.",
    result:
      "You heard the same bar start again. The remaining lessons keep Bar 1 looping so your notes stay in view.",
  },
  {
    name: "Playhead",
    title: "Start exactly where you want",
    text: "The moving line shows where you are. Pause, then tap a beat number or use ← and → to move one square at a time.",
    task: "Move the paused playhead to beat 3, at step 9. Press Play to hear it from there.",
    result:
      "Playback started on beat 3. Space also toggles play and pause in the studio.",
  },
  {
    name: "Length",
    title: "Hold a piano note",
    text: "On piano, bass and lead, higher rows sound higher. Drag right to make one note last longer. Four squares last one beat.",
    task: "Drag across at least four empty squares on the same row. Try C4 under beat 1.",
    result:
      "That’s a single sustained note. The drums underneath keep time while you play.",
  },
  {
    name: "Delete",
    title: "Erase a note",
    text: "Tap the centre of a colored note to delete the entire note. In the studio, drag a note’s right edge to resize it. Tapping an empty square adds a new note.",
    task: "Click a colored piano note to erase it. If the grid is empty, add one first.",
    result: "The whole note is gone. Try drawing a shorter one in its place.",
  },
  {
    name: "Octaves",
    title: "Find higher and lower notes",
    text: "An octave moves you to the same note names higher or lower. C5 sounds higher than C4. The arrows change your view and leave your notes where they are.",
    task: "Tap a note name to hear it. Move up or down an octave and tap the same letter again.",
    result:
      "Same letter, different pitch. Move back to the original octave to find your earlier notes.",
  },
  {
    name: "Hints",
    title: "What does this button do?",
    text: "In the studio, hover over an unfamiliar toolbar button for a moment to see a hint. Try the icons below. You can also focus them with Tab or tap them here.",
    task: "Find the button that copies selected notes.",
    result:
      "The two overlapping pages mean Copy. Next you’ll use it to repeat part of a bar.",
  },
  {
    name: "Copy",
    title: "Highlight, copy and paste",
    text: "Tap Select and drag across notes, or hold Shift while dragging. Press Copy, click a new step on the beat ruler, then press Paste. Ctrl+C and Ctrl+V work too, or use ⌘ on Mac.",
    task: "Highlight a colored note. If the grid is empty, draw a short note near beat 1 first.",
    result:
      "Your notes keep their pitch, length and spacing. In the studio, Copy with nothing highlighted copies the entire bar.",
  },
  {
    name: "Finish",
    title: "Pass the song on",
    text: "In a real band, Submit locks your notes. The next player hears your part and adds theirs. After turn four, everyone can hear the whole song.",
    task: "Try the handoff below. This is practice only. Nothing will be posted.",
    result:
      "Look for a number beside My bands when a song is ready. Open Complete and choose the track marked New song.",
  },
];
export function draw(
  notes: Note[],
  pitch: number,
  start: number,
  end: number,
  erase: boolean,
  drums: boolean,
) {
  const low = Math.min(start, end),
    high = Math.max(start, end);
  const keep = notes.filter(
    (n) => n.pitch !== pitch || n.step > high || n.step + n.length <= low,
  );
  if (erase) return keep;
  if (drums)
    for (let step = low; step <= high; step++)
      keep.push({ pitch, step, length: 1 });
  else keep.push({ pitch, step: low, length: high - low + 1 });
  return keep;
}
export function nudge(step: number, delta: number, loop: boolean) {
  const min = loop ? Math.floor(step / 16) * 16 : 0;
  return Math.max(min, Math.min(loop ? min + 15 : 63, step + delta));
}

// Drawing can skip frames, especially when a browser tab loses focus.
export function crossedBar(previous: number, current: number) {
  return previous >= 16 && previous < 32 && current >= 32;
}
