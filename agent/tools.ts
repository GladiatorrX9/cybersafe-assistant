import { z } from "zod";
import { CONTACT_IDS } from "./contacts.ts";
import { KINDS } from "./reports.ts";
import { RULES } from "./rules.ts";

const text = (max: number, d: string) => z.string().min(1).max(max).describe(d);

export const DRAFT_KINDS = ["call_script_1930", "bank_dispute", "ncrp_complaint", "family_note", "platform_report"] as const;
const RULE_IDS = RULES.map((r) => r.id) as [string, ...string[]];

/** What a scam needs from its target. A message that wants none of it can't be called a scam on a hunch. */
export const RISKY = ["money", "code_pin_or_password", "personal_details", "app_or_screen_sharing", "open_a_link_or_scan", "call_or_dial_a_number", "secrecy_or_staying_on_a_call", "nothing_risky"] as const;

/** Everything the agent can do. The descriptions are what the model reads when it decides. */
export const TOOLS = {
  read_screenshot: {
    description: "Write down the text you can read in the attached screenshot, exactly as shown. Call this first when there is a screenshot, because evidence quotes are checked against it.",
    schema: z.object({ transcript: text(5000, "The text in the picture, word for word") }),
  },
  inspect_link: {
    description: "Check a link without opening it: whose name it borrows, how old the website is, whether a phishing filter blocks it, and where a short link leads.",
    schema: z.object({ url: text(500, "The link exactly as it appears") }),
  },
  check_upi_id: {
    description: "Check a UPI ID: which app it comes from and whether it dresses up as an official body.",
    schema: z.object({ upi_id: text(80, "The token, such as [UPI_1]"), claimed_owner: text(80, "Who the message says it belongs to") }),
  },
  check_phone_number: {
    description: "Check a phone number: country, kind of number, and whether it fits who the caller says they are.",
    schema: z.object({ number: text(40, "The token, such as [PHONE_1]"), claimed_caller: text(80, "Who the caller says they are") }),
  },
  check_sms_sender: {
    description: "Check a business SMS sender name such as AD-SBIBNK-S.",
    schema: z.object({ sender: text(30, "The sender name"), claimed_sender: text(80, "Who the message says it is from") }),
  },
  lookup_ifsc: {
    description: "Find the bank and branch behind an IFSC code. Useful for telling 1930 where the money went.",
    schema: z.object({ ifsc: text(11, "The IFSC code") }),
  },
  search_official_rules: {
    description: "Search official Indian rules and advisories (RBI, Home Ministry, TRAI, CERT-In, SEBI, DoT). Use it before you state any rule, right or deadline.",
    schema: z.object({ query: text(120, "English keywords, such as 'digital arrest video call' or 'bank liability otp shared'") }),
  },
  log_evidence: {
    description: "Record the exact words that give the message away, or that show it is genuine. Quotes are compared with the message and rejected if they don't match.",
    schema: z.object({
      items: z.array(z.object({
        quote: text(220, "The shortest telling words, copied exactly from the message or screenshot. A phrase, not the whole sentence"),
        flag: text(60, "Short name for the tactic in normal words, in the user's language, such as Fake CBI officer"),
        why: text(220, "Why it matters, one plain sentence in the user's language"),
      })).min(1).max(6),
    }),
  },
  give_verdict: {
    description: "Give your judgement. Rejected until evidence is logged and every link, UPI ID, phone number, sender name and IFSC in the message has been checked.",
    schema: z.object({
      asks_for: z.enum(RISKY).describe("The riskiest thing the message itself asks for now. 'money' covers any payment, also an ordinary invoice to a new account. 'nothing_risky' if it only informs, or asks for something harmless such as coming to a known place"),
      level: z.enum(["scam", "likely_scam", "unclear", "likely_genuine"]),
      category: z.enum([...KINDS, "none"]).describe("The closest kind of scam. 'none' if it isn't one"),
      scam_type: text(60, "Short name in the user's language, or 'None'"),
      headline: text(200, "One sentence for a frightened person, in the user's language"),
      reasons: z.array(text(200, "One reason, in the user's language")).min(1).max(4),
      uncertainty: z.string().max(220).describe("What you could not check or are not sure about, in the user's language. Empty if nothing"),
      rule_ids: z.array(z.enum(RULE_IDS)).max(4).describe("Rules you found with search_official_rules that support this"),
    }),
  },
  ask_victim: {
    description: "Ask the person for facts that change the plan, then wait. One round only, at most 4 questions. Never ask for an OTP, PIN, password, CVV or full card number.",
    schema: z.object({
      questions: z.array(z.object({
        id: z.string().regex(/^[a-z_]{2,24}$/).describe("Short id such as paid_at, amount, method, shared_what, bank_name"),
        question: text(160, "The question, in the user's language"),
        kind: z.enum(["yesno", "choice", "text", "amount", "datetime"]),
        options: z.array(text(60, "An answer")).max(6).describe("For kind 'choice'. Otherwise an empty list"),
      })).min(1).max(4),
    }),
  },
  work_out_deadlines: {
    description: "Work out which RBI rule applies to a payment, the last day to report it, and any compensation. Call it whenever money was lost and you know when.",
    schema: z.object({
      paid_at: text(40, "When the money left, ISO format with +05:30, such as 2026-12-26T14:05:00+05:30"),
      loss_rupees: z.number().min(1).max(1_000_000_000),
    }),
  },
  write_timeline: {
    description: "Set out what happened in order, for the police and the bank. Use only facts from the case.",
    schema: z.object({ entries: z.array(z.object({ time: text(40, "A time or date someone gave, such as 1:28 AM, or 'Not known'. Never estimate"), event: text(200, "What happened, in English") })).min(1).max(10) }),
  },
  write_action_plan: {
    description: "Write the plan. If money was lost, the first steps must be 1930 and the bank. Never write a phone number or web address in a step: pick a contact id and the app adds it.",
    schema: z.object({
      steps: z.array(z.object({
        title: text(80, "What to do, starting with a verb, in the user's language"),
        detail: text(260, "How, in one or two short sentences, in the user's language"),
        when: z.enum(["now", "today", "week"]),
        contact: z.enum(["none", ...CONTACT_IDS] as [string, ...string[]]),
        draft: z.enum(["none", ...DRAFT_KINDS]).describe("The draft that helps with this step"),
      })).min(2).max(8),
    }),
  },
  write_draft: {
    description: "Write a message the person can send. Use tokens such as [UPI_1] for details you have, and square brackets such as [your account number] for details you don't. Any amount, number or date that isn't in the case is rejected.",
    schema: z.object({
      kind: z.enum(DRAFT_KINDS),
      subject: z.string().max(140).describe("Subject line, not repeated in the body. An empty string for a call script or a chat message"),
      body: text(2600, "The full text. English for the bank, 1930 and the cybercrime portal. The user's language for family"),
    }),
  },
  finish_case: {
    description: "Close the case once the plan and drafts are done.",
    schema: z.object({ closing: text(240, "One kind, practical sentence, in the user's language") }),
  },
} as const;

export type ToolName = keyof typeof TOOLS;
export const isTool = (n: string): n is ToolName => Object.hasOwn(TOOLS, n);

export function declarations() {
  return Object.entries(TOOLS).map(([name, t]) => {
    const { $schema: _drop, ...schema } = z.toJSONSchema(t.schema) as Record<string, unknown>;
    return { name, description: t.description, parametersJsonSchema: schema };
  });
}
