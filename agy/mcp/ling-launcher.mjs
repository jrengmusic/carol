#!/usr/bin/env node
import { spawn } from 'node:child_process'

const workspaceDir = process.env.PWD || process.cwd()
const child = spawn('ling', ['--mcp', 'project-info.md'], {
  cwd: workspaceDir,
  stdio: 'inherit',
  env: { ...process.env, PWD: workspaceDir },
})

child.on('error', (err) => {
  process.stderr.write(`${err.message}\n`)
  process.exit(1)
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 1)
})
