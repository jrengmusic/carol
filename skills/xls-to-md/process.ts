import assert from 'node:assert'

export function run(executable: string, commandArguments: string[]): string {
  const path = Bun.which(executable)
  assert(path !== null, executable + ' not found on PATH')

  const result = Bun.spawnSync([path, ...commandArguments])
  const stdout = result.stdout.toString()
  assert(result.exitCode === 0, executable + ' exited ' + result.exitCode + ': ' + (result.stderr.toString() + stdout).trim())
  return stdout
}
