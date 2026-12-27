import type { Work } from './sources';

/** The whole text of the licence of something the app contains. */
export async function licenseText({ name, licenseFile }: Work): Promise<string> {
  if (licenseFile) return (await get(licenseFile)).text();
  // Vite collects the texts of all packages that are in the app.
  const packages: { name: string; text?: string }[] = await (await get('./licenses.json')).json();
  const text = packages.find((one) => one.name === name)?.text;
  if (!text) throw new Error(`The app has no licence text for ${name}`);
  return text;
}

async function get(address: string): Promise<Response> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status} ${address}`);
  return response;
}
