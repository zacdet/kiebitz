import type { Dialogs } from './dialogs';

/** Files are saved as downloads and picked in the dialog of the browser. */
export class BrowserDialogs implements Dialogs {
  async save(name: string, content: AsyncIterable<string>): Promise<void> {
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

  async choose(): Promise<string | undefined> {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    // Outside the page, it could be cleared away while the dialog is open.
    document.body.append(input);
    try {
      const file = await new Promise<File | undefined>((resolve) => {
        input.onchange = () => resolve(input.files?.[0]);
        input.oncancel = () => resolve(undefined);
        input.click();
      });
      return await file?.text();
    } finally {
      input.remove();
    }
  }
}
