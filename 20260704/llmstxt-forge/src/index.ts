/**
 * llmstxt-forge — a zero-dependency toolkit for the llms.txt standard.
 *
 * Public API surface:
 *   - parse(source)            -> LlmsDocument
 *   - lint(source) / lintDocument(doc)
 *   - generate(spec) / specFromMarkdown(...)
 *   - audit(baseUrl, options)  -> AuditReport
 *   - formatDiagnostics / formatAuditReport
 */
export * from "./types.js";
export { parse } from "./parser.js";
export { lint, lintDocument, worstSeverity, isAbsoluteUrl } from "./linter.js";
export { generate, specFromMarkdown } from "./generator.js";
export { audit, scoreChecks, resolveLlmsUrl } from "./auditor.js";
export type { AuditOptions, FetchLike } from "./auditor.js";
export {
  formatDiagnostics,
  formatAuditReport,
  setColorEnabled,
} from "./reporter.js";
