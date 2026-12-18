import assert from 'node:assert'
import type { SheetTable } from './sheet.ts'

type ColumnEntry = { name: string; naturalWidth: number; cappedWidth?: number }

const columnOverhead = 3
const tableOverhead = 1
const nonIdentifierRun = /[^A-Za-z0-9]+/g
const identifierSeparator = '_'
const leadingDigit = /^\d/
const carriedSpaceWidth = 1
const minimumStyleWidth = 1
const styleHeader = ['## format', '', '| name | width |', '| ---- | ----- |']

export const lineLimit = 100

const lineWrapRow = '| line-wrap | ' + lineLimit + ' |'

export function getDisplayWidth(text: string): number {
  return Bun.stringWidth(text)
}

export function getBudget(columnCount: number): number {
  return lineLimit - columnOverhead * columnCount - tableOverhead
}

export function getTotal(widths: number[]): number {
  return widths.reduce((total, width) => total + width, 0)
}

function getWidthsAtLevel(headerWidths: number[], naturalWidths: number[], level: number): number[] {
  return headerWidths.map((headerWidth, columnIndex) => Math.max(headerWidth, Math.min(naturalWidths[columnIndex], level)))
}

export function getTableWidths(headerWidths: number[], naturalWidths: number[]): number[] {
  const budget = getBudget(headerWidths.length)
  assert(getTotal(headerWidths) <= budget, 'headers exceed the line limit')

  let level = Math.max(...naturalWidths)
  let widths = getWidthsAtLevel(headerWidths, naturalWidths, level)

  while (getTotal(widths) > budget) {
    level -= 1
    widths = getWidthsAtLevel(headerWidths, naturalWidths, level)
  }

  return widths
}

export function getColumnId(name: string): string {
  const identifier = name.replace(nonIdentifierRun, identifierSeparator)
  return leadingDigit.test(name) ? identifierSeparator + identifier : identifier
}

function addColumnWidth(entry: ColumnEntry, width: number, naturalWidth: number): void {
  entry.naturalWidth = Math.max(entry.naturalWidth, naturalWidth)
  if (width < naturalWidth) entry.cappedWidth = Math.min(entry.cappedWidth ?? width, width)
}

function getEntriesById(tables: SheetTable[]): Map<string, ColumnEntry> {
  const entriesById = new Map<string, ColumnEntry>()

  for (const sheetTable of tables) {
    const widths = getTableWidths(sheetTable.headerWidths, sheetTable.naturalWidths)

    sheetTable.headers.forEach((name, columnIndex) => {
      const id = getColumnId(name)
      if (!entriesById.has(id)) entriesById.set(id, { name, naturalWidth: 0 })
      addColumnWidth(entriesById.get(id)!, widths[columnIndex], sheetTable.naturalWidths[columnIndex])
    })
  }

  return entriesById
}

function getStyleWidth(entry: ColumnEntry): number {
  return entry.cappedWidth === undefined ? entry.naturalWidth : Math.max(minimumStyleWidth, entry.cappedWidth - carriedSpaceWidth)
}

export function getStyleLines(tables: SheetTable[]): string[] {
  const rows = [...getEntriesById(tables).values()].map((entry) => '| ' + entry.name + ' | ' + getStyleWidth(entry) / lineLimit + ' |')
  return [...styleHeader, lineWrapRow, ...rows]
}
