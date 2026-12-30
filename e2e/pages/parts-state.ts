/** What a test can change on the page with the parts. */
export interface Parts {
  /** The main button does nothing at the moment. */
  disabled: boolean;
  /** It is not there, and only keeps waiting. */
  hidden: boolean;
  /** Something lies on it. */
  covered: boolean;
  /** Somebody has to answer something first. */
  dialog: boolean;
  /** There is another main button. */
  second: boolean;
}
