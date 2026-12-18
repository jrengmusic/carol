const lineBreakRun = /[\r\n]+/g
const lineBreakReplacement = ' '
const columnBorder = '-+'
const headerBorder = '=+'
const tableCorner = '+'
const cellBorder = '|'
const escapedBackslash = /\\(?=[!-\/:-@\[-`{-~]|$)/g
const doubledBackslash = '\\\\'
const pipePattern = /\|/g
const escapedPipe = '\\|'

export function normalize(value: string): string {
  return value.replace(lineBreakRun, lineBreakReplacement).trim()
}

export function escape(text: string): string {
  return text.replace(escapedBackslash, doubledBackslash).replace(pipePattern, escapedPipe)
}

function getRowLine(cells: string[]): string {
  return cellBorder + cells.join(cellBorder) + cellBorder
}

export function getLines(headers: string[], rows: string[][]): string[] {
  const opening = tableCorner + columnBorder.repeat(headers.length)
  const headerClosing = tableCorner + headerBorder.repeat(headers.length)
  return [opening, getRowLine(headers), headerClosing, ...rows.flatMap((cells) => [getRowLine(cells), opening])]
}
