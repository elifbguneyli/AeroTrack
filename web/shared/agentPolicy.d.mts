// Types for agentPolicy.mjs (ADR-0012 §11). .d.mts because TS bundler resolution ignores a sibling .d.ts for .mjs.
export type RiskClass = 'A' | 'A+' | 'B' | 'C';
export type PathMode = 'app' | 'pr';
export type PolicyCode =
  | 'path_length' | 'path_invisible_char' | 'path_not_nfc' | 'path_leading_slash' | 'path_backslash' | 'path_percent'
  | 'path_empty_segment' | 'path_dot_segment' | 'path_hidden_segment' | 'path_charset' | 'path_folder'
  | 'not_text' | 'not_single_json_object' | 'invalid_json' | 'bad_keys' | 'bad_summary' | 'bad_rationale' | 'bad_risk'
  | 'bad_edit_count' | 'bad_edit_keys' | 'bad_edit_types' | 'class_c_denied' | 'class_b_claude_code_only'
  | 'search_length' | 'replace_length' | 'unknown_file' | 'search_not_found' | 'search_ambiguous'
  | 'file_too_large' | 'invisible_added' | 'secret_added' | 'guardrail_wording_added' | 'injection_added'
  | ContentJsonCode | TokensCssCode;
export type ContentJsonCode =
  | 'json_parse' | 'json_top_level' | 'json_unicode_escape' | 'json_base_invalid' | 'json_duplicate_key' | 'json_depth' | 'json_string_length' | 'json_url'
  | 'json_markup' | 'json_invisible_char' | 'json_bad_key' | 'json_shape_changed';
export type TokensCssCode =
  | 'tokens_structure_changed' | 'tokens_forbidden' | 'tokens_value_grammar' | 'tokens_value_range' | 'tokens_unresolved'
  | 'tokens_alpha_in_contrast_pair' | 'tokens_contrast';

export interface PolicyFailure { ok: false; code: PolicyCode; reason: string; path?: string; editIndex?: number }
export interface Problem<C extends PolicyCode = PolicyCode> { code: C; reason: string }
export interface Edit { path: string; search: string; replace: string }
export interface Proposal { summary: string; rationale: string; risk: 'low' | 'medium' | 'high'; edits: Edit[] }
export interface ResultFile { path: string; cls: RiskClass; baseText: string; text: string; notices: string[] }
export interface PrFile { filename: string; status: string; previous_filename?: string }
export type ReadFileAtBase = (path: string) => string | null | undefined;

export const POLICY_VERSION: 1;
export const LIMITS: Readonly<{
  maxPathLength: number; minEdits: number; maxEdits: number; minSearch: number; maxSearch: number; maxReplace: number;
  maxSummary: number; maxRationale: number; maxFileBytes: number; maxJsonString: number; maxJsonDepth: number; minContrast: number;
}>;

export function canonicalisePath(raw: unknown, mode?: PathMode): { ok: true; path: string } | PolicyFailure;
export function classifyPath(path: string): RiskClass;
export function classifyPrFiles(files: (PrFile | null | undefined)[]): { cls: RiskClass; files: { filename: string; status: string; cls: RiskClass }[] };
export function scanResultingFile(path: string, baseText: string, resultText: string): { ok: true; notices: string[] } | PolicyFailure;
export function contentJsonProblem(text: string, baseText?: string): Problem<ContentJsonCode> | null;
export function tokensCssProblem(baseText: string, resultText: string): Problem<TokensCssCode> | null;
export function parseProposal(rawText: unknown): { ok: true; proposal: Proposal; classes: RiskClass[] } | PolicyFailure;
export function applyProposal(proposal: Proposal, readFileAtBase: ReadFileAtBase): { ok: true; results: ResultFile[] } | PolicyFailure;
export function validateProposal(rawText: unknown, readFileAtBase: ReadFileAtBase): { ok: true; proposal: Proposal; results: ResultFile[] } | PolicyFailure;
/**
 * Canonical approval-hash string (ADR-0012 §6). Fails closed: throws unless proposalId is a lower-case UUID v4, baseSha is
 * 40 lower-case hex, every sha256 is 64 lower-case hex, and the result paths equal the set of edit paths.
 */
export function contentHashInput(row: {
  proposalId: string; baseSha: string; edits: Edit[]; results: { path: string; sha256: string }[];
}): string;
