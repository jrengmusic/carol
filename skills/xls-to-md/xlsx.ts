import assert from 'node:assert'
import * as Process from './process.ts'
import * as Xml from './xml.ts'

export type Rows = Map<number, Map<number, string>>

const unzipExecutable = 'unzip'
const workbookPart = 'xl/workbook.xml'
const relationshipsPart = 'xl/_rels/workbook.xml.rels'
const sharedStringsPart = 'xl/sharedStrings.xml'
const packageRoot = 'xl/'
const absoluteTargetPrefix = '/'
const alphabetSize = 26
const firstLetterCode = 'A'.charCodeAt(0)
const cellReferencePattern = /^([A-Z]+)(\d+)$/
const valuePattern = /<v>([\s\S]*?)<\/v>/

function readPart(workbook: string, part: string): string {
  return Process.run(unzipExecutable, ['-p', workbook, part])
}

function getPartName(target: string): string {
  return target.startsWith(absoluteTargetPrefix) ? target.slice(absoluteTargetPrefix.length) : packageRoot + target
}

function getRelationshipTargets(workbook: string): Map<string, string> {
  const targetsById = new Map<string, string>()

  for (const [attributes] of Xml.iterate(readPart(workbook, relationshipsPart), 'Relationship')) {
    targetsById.set(Xml.getAttribute(attributes, 'Id')!, Xml.getAttribute(attributes, 'Target')!)
  }

  return targetsById
}

export function getSheetParts(workbook: string): Map<string, string> {
  const targetsById = getRelationshipTargets(workbook)
  const partsByName = new Map<string, string>()

  for (const [attributes] of Xml.iterate(readPart(workbook, workbookPart), 'sheet')) {
    partsByName.set(Xml.getAttribute(attributes, 'name')!, getPartName(targetsById.get(Xml.getAttribute(attributes, 'r:id')!)!))
  }

  return partsByName
}

export function getSharedStrings(workbook: string): string[] {
  const partNames = Process.run(unzipExecutable, ['-Z1', workbook])
  if (partNames.includes(sharedStringsPart)) return [...Xml.iterate(readPart(workbook, sharedStringsPart), 'si')].map(([, body]) => Xml.getText(body))
  return []
}

function getValue(body: string): string {
  return body.match(valuePattern)?.[1] ?? ''
}

function getSharedText(body: string, sharedStrings: string[]): string {
  const text = sharedStrings[Number(getValue(body))]
  assert(text !== undefined, 'shared string index out of range: ' + getValue(body))
  return text
}

function getPlainText(body: string): string {
  return Xml.decode(getValue(body))
}

const textReaders = new Map<string, (body: string, sharedStrings: string[]) => string>([
  ['s', getSharedText],
  ['inlineStr', (body) => Xml.getText(body)],
])

function getColumnNumber(letters: string): number {
  return [...letters].reduce((number, letter) => number * alphabetSize + (letter.charCodeAt(0) - firstLetterCode + 1), 0)
}

function addCell(rows: Rows, attributes: string, body: string, sharedStrings: string[]): void {
  const [, letters, rowDigits] = Xml.getAttribute(attributes, 'r')!.match(cellReferencePattern)!
  const readText = textReaders.get(Xml.getAttribute(attributes, 't') ?? '') ?? getPlainText
  const rowNumber = Number(rowDigits)

  if (!rows.has(rowNumber)) rows.set(rowNumber, new Map())
  rows.get(rowNumber)!.set(getColumnNumber(letters), readText(body, sharedStrings))
}

export function getRows(workbook: string, part: string, sharedStrings: string[]): Rows {
  const rows: Rows = new Map()

  for (const [attributes, body] of Xml.iterate(readPart(workbook, part), 'c')) {
    addCell(rows, attributes, body, sharedStrings)
  }

  return rows
}
