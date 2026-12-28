import type { Area } from './picture';
import type { Reading } from './read';

/** What the page asks the worker for. */
export interface Request {
  file: Blob;
  /** Where the board is, if somebody has drawn a frame around it. */
  frame: Area | undefined;
  /** The address of what the recogniser has learned. */
  weights: string;
}

/** A part of a picture that the page can show. It may have fewer points than the picture has there. */
export interface Excerpt {
  /** It has all of the points in it, so nothing is loaded. */
  address: string;
  area: Area;
}

/** What the page gets to know, one after the other. */
export type Answer =
  /** The picture is there, all of it. */
  | { kind: 'opened'; excerpt: Excerpt }
  /** Now the app has read it. If there is a board, the page gets that part as large as it can. */
  | { kind: 'read'; reading: Reading; excerpt?: Excerpt }
  /** The file is no picture, or one that this browser does not know. */
  | { kind: 'noPicture' }
  /** The recogniser could not be loaded. */
  | { kind: 'notLoaded' };
