export function getLastAssistantText(messages) {
  const message = messages.findLast((candidate) => candidate.type === 'assistant')
  return (message?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n')
}
