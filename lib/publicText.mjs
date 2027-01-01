// This check supplements user reports and admin review.
export function unsuitable(value) {
  if (typeof value !== "string") return true;
  const text = value.normalize("NFKC").toLowerCase();
  if (
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]|https?:\/\/|www\.|discord\.gg\/|\b\S+@\S+\.\w+|([a-z0-9])\1{11}/iu.test(
      text,
    )
  )
    return true;
  const words = text
    .replaceAll("_", " ")
    .replaceAll("0", "o")
    .replaceAll("1", "i")
    .replaceAll("3", "e")
    .replaceAll("4", "a");
  return /\b(fuck(?:ing|er)?|bitch|cunt|nigg(?:a|er)s?|faggots?|kill yourself|free followers)\b/i.test(
    words,
  );
}
