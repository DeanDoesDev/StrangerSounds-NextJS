import type { Note } from "../store";

export const lessons = [
  {
    name: "Drums",
    title: "Place a kick",
    text: "Each row is a drum sound. Each square is a moment in time. The grid plays from left to right, so sounds in the same column play together.",
    task: "Add a kick under beat 1, then press Play.",
    result:
      "You’ve put the kick on the first beat. Try dragging across empty drum pads to add a run of hits.",
  },
  {
    name: "Bars",
    title: "Count four beats",
    text: "A bar is a group of beats. Here, count 1, 2, 3, 4 for one bar. Each beat has four small steps, so a bar has 16 steps. This practice loop has four bars.",
    task: "Select Bar 2. Press Play and watch the song move into Bar 3.",
    result:
      "That’s the boundary between two bars. After Bar 4, the song returns to Bar 1.",
  },
  {
    name: "Loop",
    title: "Repeat one bar",
    text: "A loop repeats the same music. Use it to hear changes to one bar without waiting for the other three. In the studio, selecting another bar moves the loop. Here we’ll stay on Bar 1.",
    task: "Turn on Loop this bar and play until the playhead wraps around.",
    result:
      "You heard the same bar start again. The remaining lessons keep Bar 1 looping so your notes stay in view.",
  },
  {
    name: "Playhead",
    title: "Start exactly where you want",
    text: "The playhead marks your spot in the song. Pause, then press ← or → to move one step at a time. You can also click or drag along the beat numbers.",
    task: "Move the paused playhead to beat 3, at step 9. Press Play to hear it from there.",
    result:
      "Playback started on beat 3. Space also toggles play and pause in the studio.",
  },
  {
    name: "Length",
    title: "Hold a piano note",
    text: "Start on an empty piano square. Hold down and drag sideways before you let go. A wider note lasts longer. Four squares equal one beat. This works on Bass and Lead too. In solo you can choose any sound. In a band the genre determines your sound.",
    task: "Drag across at least four empty squares on the same row. Try C4 under beat 1.",
    result:
      "That’s a single sustained note. The drums underneath keep time while you play.",
  },
  {
    name: "Delete",
    title: "Erase a note",
    text: "Click any part of a colored note to delete the entire note. In the studio, drag a note’s right edge to resize it. Clicking an empty square adds a new note.",
    task: "Click a colored piano note to erase it. If the grid is empty, add one first.",
    result: "The whole note is gone. Try drawing a shorter one in its place.",
  },
  {
    name: "Octaves",
    title: "Find higher and lower notes",
    text: "An octave is 12 semitones. C5 sounds higher than C4 but has the same letter name. The octave arrows change which rows you see. Existing notes stay at their original pitch and still play.",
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
    text: "Hold Shift and drag across notes, or turn on Select and drag. Press Copy, click a new step on the beat ruler, then press Paste. Ctrl+C and Ctrl+V work too, or use ⌘ on Mac.",
    task: "Highlight a colored note. If the grid is empty, draw a short note near beat 1 first.",
    result:
      "Your notes keep their pitch, length and spacing. In the studio, Copy with nothing highlighted copies the entire bar.",
  },
  {
    name: "Finish",
    title: "Pass the song on",
    text: "In a new band, your first four bars repeat as bars 5–8 until you choose Customize second half. You can hear earlier parts and view their locked notes. Submit locks your part and passes the song to the next player. Find the finished mix in My bands after all four turns.",
    task: "Check your band’s theme and assigned sound before you start. In solo, the theme is optional and all sounds are available.",
    result: "",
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
