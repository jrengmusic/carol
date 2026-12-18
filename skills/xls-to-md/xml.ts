import assert from 'node:assert'

const namedReferences = new Map([['lt', '<'], ['gt', '>'], ['amp', '&'], ['quot', '"'], ['apos', "'"]])
const numericReferences = [
  { pattern: /^#x([0-9A-Fa-f]+)$/, base: 16 },
  { pattern: /^#(\d+)$/, base: 10 },
]
const referencePattern = /&([#A-Za-z0-9]+);/g
const phoneticRunPattern = /<rPh[\s>][\s\S]*?<\/rPh>/g
const textOpeningPattern = /<t\s[^>]*>/g
const textRunPattern = /<t>([\s\S]*?)<\/t>/g
const plainTextOpening = '<t>'
const selfClosingMark = '/'

function getReferenceCharacter(name: string): string {
  const named = namedReferences.get(name)
  if (named !== undefined) return named

  for (const numeric of numericReferences) {
    const digits = name.match(numeric.pattern)?.[1]
    if (digits !== undefined) return String.fromCodePoint(Number.parseInt(digits, numeric.base))
  }

  throw new Error('unknown XML reference: &' + name + ';')
}

export function decode(text: string): string {
  return text.replace(referencePattern, (reference, name) => getReferenceCharacter(name))
}

export function getAttribute(attributes: string, name: string): string | undefined {
  const value = attributes.match(new RegExp('\\s' + name + '="([^"]*)"'))?.[1]
  return value === undefined ? undefined : decode(value)
}

export function getText(fragment: string): string {
  const plain = fragment.replace(phoneticRunPattern, '').replace(textOpeningPattern, plainTextOpening)
  return [...plain.matchAll(textRunPattern)].map(([, run]) => decode(run)).join('')
}

export function* iterate(xml: string, name: string): Generator<[string, string]> {
  const opening = new RegExp('<' + name + '[\\s>/]', 'g')
  const closing = '</' + name + '>'

  for (let match = opening.exec(xml); match !== null; match = opening.exec(xml)) {
    const tagEnd = xml.indexOf('>', match.index)
    const attributes = xml.slice(match.index + name.length + 1, tagEnd)

    if (attributes.endsWith(selfClosingMark)) {
      opening.lastIndex = tagEnd + 1
      yield [attributes, '']
    } else {
      const closingStart = xml.indexOf(closing, tagEnd + 1)
      assert(closingStart !== -1, 'unclosed <' + name + '> element')
      opening.lastIndex = closingStart + closing.length
      yield [attributes, xml.slice(tagEnd + 1, closingStart)]
    }
  }
}
