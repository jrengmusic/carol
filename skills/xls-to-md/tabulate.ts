import assert from 'node:assert'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import * as Grid from './grid.ts'
import * as Process from './process.ts'
import * as Sheet from './sheet.ts'
import type { SheetTable } from './sheet.ts'
import * as Spec from './spec.ts'
import * as Widths from './widths.ts'
import * as Xlsx from './xlsx.ts'

type NamedTable = SheetTable & { name: string }
type OverlongRun = { first: number; last: number; width: number }

const exitCodeSuccess = 0
const exitCodeDriverError = 1
const exitCodeSpecError = 2
const castExecutable = 'cast'
const styleFileName = '.cast-format'
const lineBreak = /\r?\n/g
const newlineEscape = '\\n'

function report(line: string): void {
  process.stdout.write(line + '\n')
}

function getOneLine(value: string): string {
  return value.replace(lineBreak, newlineEscape)
}

function getTables(spec: Spec.Spec): { tables: NamedTable[]; errors: string[] } {
  const sheetParts = Xlsx.getSheetParts(spec.workbook)
  const sharedStrings = Xlsx.getSharedStrings(spec.workbook)
  const tables: NamedTable[] = []
  const errors: string[] = []

  spec.sheets.forEach((sheetSpec, sheetIndex) => {
    const label = 'spec.sheets[' + (sheetIndex + 1) + ']'
    const part = sheetParts.get(sheetSpec.name)

    if (part === undefined) {
      errors.push(label + '.name: sheet "' + sheetSpec.name + '" not in workbook')
    } else {
      const { sheetTable, errors: sheetErrors } = Sheet.getTable(Xlsx.getRows(spec.workbook, part, sharedStrings), sheetSpec.columns, label)
      errors.push(...sheetErrors)
      if (sheetTable !== undefined) tables.push({ ...sheetTable, name: sheetSpec.name })
    }
  })

  return { tables, errors }
}

function getMarkdownLines(tables: NamedTable[]): string[] {
  return tables.flatMap((sheetTable, tableIndex) => [
    ...(tableIndex > 0 ? [''] : []),
    '## ' + sheetTable.name,
    '',
    ...Grid.getLines(sheetTable.headers, sheetTable.rows),
  ])
}

function writeLines(path: string, lines: string[]): void {
  writeFileSync(path, lines.join('\n') + '\n')
}

function getOverlongRuns(lines: string[]): OverlongRun[] {
  const runs: OverlongRun[] = []

  lines.forEach((line, lineIndex) => {
    const width = Widths.getDisplayWidth(line)
    const lineNumber = lineIndex + 1
    const lastRun = runs.at(-1)

    if (width > Widths.lineLimit) {
      if (lastRun !== undefined && lastRun.width === width && lastRun.last === lineNumber - 1) lastRun.last = lineNumber
      else runs.push({ first: lineNumber, last: lineNumber, width })
    }
  })

  return runs
}

function getOverlongText(runs: OverlongRun[]): string {
  return runs.map((run) => (run.first === run.last ? String(run.first) : run.first + '-' + run.last) + '=' + run.width).join(' ')
}

function checkWidths(path: string): void {
  const runs = getOverlongRuns(readFileSync(path, 'utf8').split('\n'))
  assert(runs.length === 0, 'lines over ' + Widths.lineLimit + ' columns (line=width): ' + getOverlongText(runs))
}

function run(spec: Spec.Spec): string[] {
  const { tables, errors } = getTables(spec)

  if (errors.length === 0) {
    const stylePath = join(dirname(spec.output), styleFileName)
    writeLines(spec.output, getMarkdownLines(tables))
    writeLines(stylePath, Widths.getStyleLines(tables))
    Process.run(castExecutable, ['--format', '-i', '--style=file:' + stylePath, spec.output])
    checkWidths(spec.output)
  }

  return errors
}

function main(specPath: string): number {
  const { spec, errors } = Spec.read(specPath)

  if (errors.length === 0) {
    try {
      errors.push(...run(spec!))
    } catch (error) {
      report('DRIVER ERROR ' + getOneLine((error as Error).message))
      return exitCodeDriverError
    }
  }

  errors.forEach((message) => report('SPEC ERROR ' + message))
  return errors.length === 0 ? exitCodeSuccess : exitCodeSpecError
}

const specPath = process.argv[2]
assert(specPath !== undefined, 'usage: bun tabulate.ts <spec-path>')
process.exit(main(specPath))
