/** Running headers sit at the very top of every Mitchell page (y ≈ 743-763). */
export const HEADER_Y = 735;

const PATTERNS = [
  /^Courtesy of MAZDA MOTORS CORP\.?$/i,
  /^Microsoft$/,
  /Mitchell Repair Information Company/i,
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \w+ \d{1,2},/,
  /^Page \d+$/,
];

export function isBoilerplate(text: string) {
  return PATTERNS.some((re) => re.test(text.trim()));
}
