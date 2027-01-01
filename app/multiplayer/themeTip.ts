// Suggestions only. The genre still sets the instrument pool and project tempo.
const ideas: Record<string, string[]> = {
  "Happy bounce": [
    "Keep a steady kick and add a light clap between hits.",
    "Try short notes that alternate between a low row and a high row.",
    "Tap two rows in the same column. Leave a gap and repeat.",
    "Try three short notes going up, then jump back down.",
  ],
  "Slow and sad": [
    "Put one soft snare on beat 3. Leave space around it.",
    "Hold low notes and leave space before each change.",
    "Try holding two notes together. Let one last longer.",
    "Play three long notes, each lower than the last. Leave a gap.",
  ],
  "Fast and frantic": [
    "Add short taps close together on the Closed hat row.",
    "Repeat one low note and add a quick tap just before it repeats.",
    "Play three notes in a row, going from low to high.",
    "Repeat one short idea and push it higher each time.",
  ],
  "Soft and laid-back": [
    "Try a quiet rimshot instead of a loud snare.",
    "Hold a warm low note across the beat.",
    "Hold two notes together for a soft, full sound.",
    "Leave long pauses between soft answers to the piano.",
  ],
  "Tense pulse": [
    "Repeat a low tom and interrupt it with sudden silence.",
    "Keep returning to the same low note to hold the tension.",
    "Try two neighbouring notes close together at low volume.",
    "Repeat two notes, then stop just before the second one.",
  ],
  "Big and triumphant": [
    "Tap the toms from high to low, then try a crash.",
    "Start low with the kick drum, then try a higher note.",
    "Hold a low note and a high note together.",
    "Climb three rows, then drag the highest note to hold it.",
  ],
  "Warm and romantic": [
    "Let a soft kick and occasional hat leave room for the melody.",
    "Join two long notes with a short one in between.",
    "Start low. Add a higher note while the first still plays.",
    "Play two notes. Repeat them on higher rows.",
  ],
  "Funky groove": [
    "Add a quiet snare tap just before a strong beat.",
    "Play short notes in the gaps between kick hits.",
    "Play two short notes together between numbered beats.",
    "Echo the rhythm of the bass without filling every gap.",
  ],
  "Dreamy and slow": [
    "Tap a cymbal once. Let it fade before the next hit.",
    "Drag one low note across four squares. Try another.",
    "Hold a high note. Change the notes underneath it.",
    "Hold a high note, leave a gap, then repeat it.",
  ],
  "Heavy and fierce": [
    "Pair a hard kick with a low tom for extra weight.",
    "Try short repeated low notes with sudden stops.",
    "Try two rows with the same letter, one low and one high.",
    "Try one long low note followed by two short ones.",
  ],
  "Playful and bouncy": [
    "Trade short hits between the high and low toms.",
    "Hop from low to high and leave a surprise rest.",
    "Tap two low rows together. Repeat on two high rows.",
    "Try a wide leap followed by a tiny step back.",
  ],
  "Hopeful build": [
    "Start with a kick drum. Add the Closed hat row later.",
    "Start with long notes and add movement near the end.",
    "Repeat the same two notes together. Add a higher one.",
    "Start low and save your highest note for the last bar.",
  ],
};
export function themeTip(theme: string, role: number) {
  return ideas[theme.split(" · ")[0]]?.[role];
}
