import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import * as Grid from './grid.ts'

export type Spec = { workbook: string; output: string; sheets: { name: string; columns: string[] }[] }

type FieldSchema =
  | { kind: 'value'; expects: string; check: (value: unknown) => boolean }
  | { kind: 'list'; expects: string; item: FieldSchema }
  | { kind: 'object'; expects: string; fields: Record<string, FieldSchema> }

const text: FieldSchema = { kind: 'value', expects: 'string', check: (value) => typeof value === 'string' }
const headerText: FieldSchema = { kind: 'value', expects: 'string with text', check: (value) => typeof value === 'string' && Grid.normalize(value) !== '' }
const absolutePath: FieldSchema = { kind: 'value', expects: 'absolute path', check: (value) => typeof value === 'string' && isAbsolute(value) }

const schema: FieldSchema = {
  kind: 'object',
  expects: 'object',
  fields: {
    workbook: absolutePath,
    output: absolutePath,
    sheets: {
      kind: 'list',
      expects: 'non-empty list',
      item: {
        kind: 'object',
        expects: 'object',
        fields: {
          name: text,
          columns: { kind: 'list', expects: 'non-empty list', item: headerText },
        },
      },
    },
  },
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const validators = {
  value: (value: unknown, fieldSchema: Extract<FieldSchema, { kind: 'value' }>, label: string, errors: string[]) => {
    if (!fieldSchema.check(value)) errors.push(label + ': expected ' + fieldSchema.expects)
  },
  list: (value: unknown, fieldSchema: Extract<FieldSchema, { kind: 'list' }>, label: string, errors: string[]) => {
    if (Array.isArray(value) && value.length > 0) {
      value.forEach((item, itemIndex) => validate(item, fieldSchema.item, label + '[' + (itemIndex + 1) + ']', errors))
    } else {
      errors.push(label + ': expected ' + fieldSchema.expects)
    }
  },
  object: (value: unknown, fieldSchema: Extract<FieldSchema, { kind: 'object' }>, label: string, errors: string[]) => {
    if (isObject(value)) {
      for (const name of Object.keys(fieldSchema.fields).sort()) {
        const field = fieldSchema.fields[name]
        if (value[name] === undefined) errors.push(label + '.' + name + ': missing, expected ' + field.expects)
        else validate(value[name], field, label + '.' + name, errors)
      }

      for (const name of Object.keys(value).sort()) {
        if (!(name in fieldSchema.fields)) errors.push(label + '.' + name + ': unknown field')
      }
    } else {
      errors.push(label + ': expected object')
    }
  },
}

function validate(value: unknown, fieldSchema: FieldSchema, label: string, errors: string[]): void {
  validators[fieldSchema.kind](value, fieldSchema as never, label, errors)
}

function decode(content: string): { spec?: Spec; errors: string[] } {
  try {
    return { spec: JSON.parse(content), errors: [] }
  } catch (error) {
    return { errors: ['spec: invalid JSON: ' + (error as Error).message] }
  }
}

export function read(specPath: string): { spec?: Spec; errors: string[] } {
  if (existsSync(specPath)) {
    const { spec, errors } = decode(readFileSync(specPath, 'utf8'))
    if (errors.length === 0) validate(spec, schema, 'spec', errors)
    return { spec, errors }
  }

  return { errors: ['spec: cannot open ' + specPath] }
}
