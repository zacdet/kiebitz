/** Saves a file as a download. */
export async function download(name: string, content: AsyncIterable<string>): Promise<void> {
  const pieces: string[] = [];
  for await (const piece of content) pieces.push(piece);
  const url = URL.createObjectURL(new Blob(pieces, { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Not at once, because the browser may not have begun to read it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The file that the player picks. The Mac app opens a dialog for that as a browser does. `accept`
 * says which files they can take, as for any field of a page.
 */
export async function choose(accept = '.json,application/json'): Promise<Blob | undefined> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.hidden = true;
  // Outside the page, it could be cleared away while the dialog is open.
  document.body.append(input);
  try {
    return await new Promise((resolve) => {
      input.onchange = () => resolve(input.files?.[0]);
      input.oncancel = () => resolve(undefined);
      input.click();
    });
  } finally {
    input.remove();
  }
}
