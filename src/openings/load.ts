import address from '../../content/openings/openings.json?url';
import { Openings } from './openings';

let loading: Promise<Openings> | undefined;

/**
 * The names of openings. They are loaded when somebody needs them for the first time, and stay. If
 * that fails, the next one to ask has it tried again.
 */
export function loadOpenings(): Promise<Openings> {
  loading ??= fetchOpenings().catch((reason: unknown) => {
    loading = undefined;
    throw reason;
  });
  return loading;
}

async function fetchOpenings(): Promise<Openings> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return new Openings(await response.json());
}
