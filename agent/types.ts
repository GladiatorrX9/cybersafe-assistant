export type Lang = "en" | "hi" | "mr";
export type Situation = "paid" | "shared" | "suspicious";

export type CheckStatus = "bad" | "warn" | "good" | "info" | "failed";

/** The result of one real check. `failed` means the check could not run. */
export interface CheckResult {
  tool: string;
  target: string;
  status: CheckStatus;
  summary: string;
  facts: string[];
  /** A large site where anyone can put a page, so a report about it would mark the wrong one. */
  shared?: boolean;
}

export type ShareKind = "phone" | "upi" | "site";
/** Something a scam used, that the person can choose to share with others. */
export interface Shareable { kind: ShareKind; value: string }

export interface Evidence {
  id: string;
  quote: string;
  flag: string;
  why: string;
}

export type VerdictLevel = "scam" | "likely_scam" | "unclear" | "likely_genuine";

export interface Verdict {
  level: VerdictLevel;
  scam_type: string;
  category?: string;
  headline: string;
  reasons: string[];
  uncertainty: string;
  rule_ids: string[];
}

export type QuestionKind = "yesno" | "choice" | "text" | "amount" | "datetime";

export interface Question {
  id: string;
  question: string;
  kind: QuestionKind;
  options: string[];
}

export type StepWhen = "now" | "today" | "week";

export interface PlanStep {
  title: string;
  detail: string;
  when: StepWhen;
  contact: string | null;
  draft: DraftKind | null;
}

export type DraftKind =
  | "call_script_1930"
  | "bank_dispute"
  | "ncrp_complaint"
  | "family_note"
  | "platform_report";

export interface Draft {
  kind: DraftKind;
  subject: string;
  body: string;
}

export interface Deadlines {
  paid_at: string;
  minutes_since: number;
  regime: "until-2026" | "from-2027";
  report_by: string;
  report_rule: string;
  bank_reply_by: string;
  ombudsman_from: string;
  compensation: { possible: boolean; amount: number | null; why: string };
  rule_ids: string[];
}

export interface TimelineEntry {
  time: string;
  event: string;
}

export interface CaseFile {
  text: string;
  transcript: string;
  evidence: Evidence[];
  checks: CheckResult[];
  verdict: Verdict | null;
  answers: { question: string; answer: string }[];
  deadlines: Deadlines | null;
  timeline: TimelineEntry[];
  plan: PlanStep[];
  drafts: Draft[];
  rules_used: string[];
  closing: string;
}

export type AgentEvent =
  | { t: "say"; text: string }
  | { t: "tool_start"; id: string; name: string; target: string }
  | { t: "tool_end"; id: string; name: string; result: CheckResult | null; note: string }
  | { t: "rejected"; id: string; name: string; reason: string }
  | { t: "case"; file: CaseFile }
  | { t: "ask"; questions: Question[]; state: string }
  /** The next request carries on from here. With `rewind`, the last turn was cut off and is done again. */
  | { t: "continue"; state: string; rewind?: boolean }
  /** Sent between turns, so a refreshed page can carry on from there. A big state is left out. */
  | { t: "saved"; state?: string }
  | { t: "done"; file: CaseFile; turns: number; toolCalls: number }
  /** After a scam verdict: what the person may share, and the signed receipt that makes it count. */
  | { t: "share"; items: Shareable[]; receipt: string }
  | { t: "error"; code: "busy" | "limit" | "model" | "declined" | "unheard" | "expired" | "bad_request"; message: string; state?: string };

export interface Recording {
  recorded_at: string;
  lang: Lang;
  situation: Situation;
  text: string;
  model: string;
  events: { at: number; e: AgentEvent }[];
}

export function emptyCase(text: string): CaseFile {
  return {
    text,
    transcript: "",
    evidence: [],
    checks: [],
    verdict: null,
    answers: [],
    deadlines: null,
    timeline: [],
    plan: [],
    drafts: [],
    rules_used: [],
    closing: "",
  };
}
