export async function share(
  title: string,
  path = location.pathname + location.search,
) {
  const url = new URL(path, location.origin).href;
  try {
    if (navigator.share) await navigator.share({ title, text: title, url });
    else {
      await navigator.clipboard.writeText(title + " " + url);
      window.alert("Copied to clipboard.");
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError")
      window.prompt("Share this link", url);
  }
}
