import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(new URL("../apps/web/package.json", import.meta.url))
const ts = require("typescript")

const base = process.env.TYPE_ASSERTION_BASE ?? ""
const isZeroSha = /^0+$/.test(base)
const diffArgs = isZeroSha
  ? ["ls-files", "-z", "--", "*.ts", "*.tsx"]
  : [
      "diff",
      "--no-renames",
      "--unified=0",
      base,
      "HEAD",
      "--",
      "*.ts",
      "*.tsx",
      ":(exclude)apps/web/src/routeTree.gen.ts",
    ]

const output = execFileSync("git", diffArgs, { encoding: "utf8" })
const addedLinesByFile = new Map()

if (isZeroSha) {
  for (const file of output.split("\0").filter(Boolean)) {
    const source = readFileSync(file, "utf8")
    addedLinesByFile.set(
      file,
      new Set(source.split("\n").map((_, index) => index + 1)),
    )
  }
} else {
  let currentFile = ""
  for (const line of output.split("\n")) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6)
      if (currentFile !== "/dev/null") {
        addedLinesByFile.set(currentFile, new Set())
      }
      continue
    }
    if (line.startsWith("@@")) {
      const match = line.match(/\+(\d+)(?:,(\d+))? @@/)
      if (!match || !currentFile) continue
      const firstLine = Number(match[1])
      const lineCount = match[2] === undefined ? 1 : Number(match[2])
      const addedLines = addedLinesByFile.get(currentFile)
      for (let index = 0; index < lineCount; index += 1) {
        addedLines.add(firstLine + index)
      }
    }
  }
}

const findings = []
for (const [file, addedLines] of addedLinesByFile) {
  if (file.endsWith("routeTree.gen.ts")) continue
  let sourceText
  try {
    sourceText = readFileSync(file, "utf8")
  } catch {
    continue
  }
  const source = ts.createSourceFile(
    file,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )

  const overlapsAddedLine = (node) => {
    const start = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
    const end = source.getLineAndCharacterOfPosition(node.getEnd()).line + 1
    for (let line = start; line <= end; line += 1) {
      if (addedLines.has(line)) return true
    }
    return false
  }

  const visit = (node) => {
    if (
      (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) &&
      node.type.kind === ts.SyntaxKind.AnyKeyword &&
      overlapsAddedLine(node)
    ) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      findings.push(`${file}:${line}: explicit any assertion`)
    }

    if (ts.isAsExpression(node) && node.type.kind === ts.SyntaxKind.UnknownKeyword) {
      let outer = node.parent
      while (ts.isParenthesizedExpression(outer)) outer = outer.parent
      if (
        (ts.isAsExpression(outer) || ts.isTypeAssertionExpression(outer)) &&
        overlapsAddedLine(outer)
      ) {
        const line = source.getLineAndCharacterOfPosition(outer.getStart(source)).line + 1
        findings.push(`${file}:${line}: chained unknown assertion`)
      }
    }

    ts.forEachChild(node, visit)
  }
  visit(source)
}

if (findings.length > 0) {
  process.stderr.write(`${findings.join("\n")}\n`)
  process.stderr.write("Unsafe TypeScript assertions are not allowed in added code.\n")
  process.exitCode = 1
} else {
  process.stdout.write("No unsafe assertions found in added TypeScript code.\n")
}
