// The transfer-code QR as plain path data, so React draws it and no library markup is put into the page.

/** The QR's dark modules as one SVG path, a unit square per module, inside a quiet zone of `margin` modules. */
export function qrPath(size: number, isDark: (row: number, column: number) => boolean, margin = 2) {
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) if (isDark(row, column)) path += `M${column + margin} ${row + margin}h1v1h-1z`;
  }
  return path;
}
