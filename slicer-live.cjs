// LM Studio stdio entry point. No project or model argument is required.
process.argv.push('--live','--mcp')
require('./slicer-agent.cjs')
