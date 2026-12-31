export function toBase64(data: Uint8Array): string {
  let binary = '';
  // In parts, because a function takes a limited number of arguments.
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(binary);
}
/** Throws when it is something else. */
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
