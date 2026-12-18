import * as Grid from './grid.ts'
import * as Widths from './widths.ts'
import type { Rows } from './xlsx.ts'

export type SheetTable = { headers: string[]; rows: string[][]; headerWidths: number[]; naturalWidths: number[] }

const headerRowNumber = 1
const ambiguousCount = 2
const problems = new Map<number, (header: string) => string>([
  [0, (header) => 'header "' + header + '" not in row 1'],
  [ambiguousCount, (header) => 'header "' + header + '" occurs more than once in row 1'],
])

function getNumbersByHeader(headerRow: Map<number, string>): Map<string, number[]> {
  const numbersByHeader = new Map<string, number[]>()

  for (const [columnNumber, header] of headerRow) {
    const text = Grid.normalize(header)
    numbersByHeader.set(text, [...(numbersByHeader.get(text) ?? []), columnNumber])
  }

  return numbersByHeader
}

function findColumnNumbers(rows: Rows, columns: string[], label: string): { columnNumbers: number[]; errors: string[] } {
  const numbersByHeader = getNumbersByHeader(rows.get(headerRowNumber) ?? new Map())
  const errors: string[] = []

  const columnNumbers = columns.map((column, columnIndex) => {
    const header = Grid.normalize(column)
    const numbers = numbersByHeader.get(header) ?? []
    const problem = problems.get(Math.min(numbers.length, ambiguousCount))

    if (problem !== undefined) errors.push(label + '.columns[' + (columnIndex + 1) + ']: ' + problem(header))
    return numbers[0]
  })

  return { columnNumbers, errors }
}

function getTexts(row: Map<number, string>, columnNumbers: number[]): string[] {
  return columnNumbers.map((columnNumber) => Grid.normalize(row.get(columnNumber) ?? ''))
}

function getBodyRows(rows: Rows, columnNumbers: number[]): string[][] {
  return [...rows.keys()]
    .sort((first, second) => first - second)
    .filter((rowNumber) => rowNumber > headerRowNumber)
    .map((rowNumber) => getTexts(rows.get(rowNumber)!, columnNumbers))
    .filter((texts) => texts.some((text) => text !== ''))
    .map((texts) => texts.map((text) => Grid.escape(text)))
}

function getNaturalWidths(headerWidths: number[], bodyRows: string[][]): number[] {
  return headerWidths.map((headerWidth, columnIndex) =>
    bodyRows.reduce((width, cells) => Math.max(width, Widths.getDisplayWidth(cells[columnIndex])), headerWidth))
}

function buildTable(rows: Rows, columns: string[], columnNumbers: number[], label: string): { sheetTable?: SheetTable; errors: string[] } {
  const headers = columns.map((column) => Grid.escape(Grid.normalize(column)))
  const headerWidths = headers.map((header) => Widths.getDisplayWidth(header))
  const needed = Widths.getTotal(headerWidths)
  const budget = Widths.getBudget(headerWidths.length)

  if (needed > budget) return { errors: [label + '.columns: headers need ' + needed + ' columns, limit is ' + budget] }

  const bodyRows = getBodyRows(rows, columnNumbers)
  return { sheetTable: { headers, rows: bodyRows, headerWidths, naturalWidths: getNaturalWidths(headerWidths, bodyRows) }, errors: [] }
}

export function getTable(rows: Rows, columns: string[], label: string): { sheetTable?: SheetTable; errors: string[] } {
  const { columnNumbers, errors } = findColumnNumbers(rows, columns, label)
  if (errors.length === 0) return buildTable(rows, columns, columnNumbers, label)
  return { errors }
}
