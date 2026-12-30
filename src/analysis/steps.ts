/**
 * The steps on the way to another position. None of them has an address of its own, but each has a
 * place in the history. So the way back leads from one to the one before, and in the end out of here.
 *
 * Only a click may lead to a new place. If a page adds one by itself, the button of the browser
 * passes over where the page was before that, and may lead out of the app.
 */
export type Step =
  /** Opening a picture of it, and saying where the board is there. */
  | 'picture'
  /** Setting up the pieces. */
  | 'pieces'
  /** Saying who can still castle. */
  | 'question';

/** All that have led here, with the one that is here now. The history keeps them for every place. */
const steps = (): Step[] => (Array.isArray(history.state) ? history.state : []);

/** Which one is here now, if any. */
export const currentStep = (): Step | undefined => steps().at(-1);

/** This one comes next. */
export function addStep(step: Step) {
  history.pushState([...steps(), step], '');
}

/** This one takes the place of the one that is here now. */
export function replaceStep(step: Step) {
  history.replaceState([...steps().slice(0, -1), step], '');
}

/** Goes back to the place from where the first one has begun. */
export function leaveSteps() {
  const { length } = steps();
  if (length > 0) history.go(-length);
}

/** Goes back to the place of the first one, unless it is here. `popstate` says when it is there. */
export function goToFirst(): boolean {
  const before = steps().length - 1;
  if (before > 0) history.go(-before);
  return before > 0;
}
