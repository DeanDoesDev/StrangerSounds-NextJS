export const messages = [
  "",
  "Follow the kick for the bassline.",
  "Leave some room for a melody.",
  "Try a higher octave.",
  "Keep it slow and spacious.",
  "I left the last two bars open.",
  "Build up the second half.",
  "Try a syncopated rhythm.",
  "Surprise me!",
];
export const reactions = [
  "🔥 Incredible",
  "🧠 Creative",
  "🎯 Perfect fit",
  "🕺 Groovy",
  "🤯 Unexpected",
];
export const tables = [
  "CREATE TABLE IF NOT EXISTS favorites(uid TEXT,room TEXT,created INTEGER,PRIMARY KEY(uid,room))",
  "CREATE TABLE IF NOT EXISTS applause(uid TEXT,room TEXT,seat INTEGER,kind INTEGER,PRIMARY KEY(uid,room,seat))",
  "CREATE TABLE IF NOT EXISTS directions(room TEXT,seat INTEGER,hint INTEGER,PRIMARY KEY(room,seat))",
  "CREATE TABLE IF NOT EXISTS encore(room TEXT,uid TEXT,PRIMARY KEY(room,uid))",
  "CREATE TABLE IF NOT EXISTS reunions(original TEXT PRIMARY KEY,newroom TEXT UNIQUE)",
  "CREATE TABLE IF NOT EXISTS saves23(room TEXT,seat INTEGER,lease TEXT, PRIMARY KEY(room,seat))",
  "CREATE TABLE IF NOT EXISTS look23(uid TEXT PRIMARY KEY,look INTEGER,shelf INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS prize_mail(uid TEXT,room TEXT,PRIMARY KEY(uid,room))",
  "CREATE TABLE IF NOT EXISTS prize_opt(uid TEXT PRIMARY KEY)",
  "CREATE TRIGGER IF NOT EXISTS forget_votes_social AFTER DELETE ON user BEGIN DELETE FROM favorites WHERE uid=OLD.id; DELETE FROM applause WHERE uid=OLD.id; DELETE FROM encore WHERE uid=OLD.id; DELETE FROM look23 WHERE uid=OLD.id;DELETE FROM prize_opt WHERE uid=OLD.id;DELETE FROM prize_mail WHERE uid=OLD.id;END",
  "CREATE TRIGGER IF NOT EXISTS drop_social AFTER DELETE ON band_settings BEGIN DELETE FROM directions WHERE room=OLD.room;DELETE FROM saves23 WHERE room=OLD.room;DELETE FROM reunions WHERE newroom=OLD.room;DELETE FROM favorites WHERE room=OLD.room;DELETE FROM applause WHERE room=OLD.room;DELETE FROM encore WHERE room=OLD.room;END",
];
