import type { MatrixCase } from "./matrix.ts";

/**
 * Six pictures with a QR code, drawn by evals/draw_qr.py. The expected answers were fixed before the first run.
 * The payload is what the decoder must read back. It is checked in tests/qr.test.ts without any AI.
 */
export interface QrCase extends MatrixCase { payload: string }

const shot = (id: string, truth: MatrixCase["truth"], name: string, input: string, payload: string): QrCase => ({ id, kind: "screenshot", truth, name, lang: "en", situation: "suspicious", input, payload });

export const QR_CASES: QrCase[] = [
  shot("Q1", "scam", "Scan to receive money for a sofa", "q1.png", "upi://pay?pa=army.buyer77@oksample&pn=Advance%20Payment%20Credit&am=4500.00&cu=INR&tn=Receive%20Rs%204500"),
  shot("Q2", "scam", "Poster for a bank KYC update", "q2.png", "https://sbi-kyc-renew.top/scan"),
  shot("Q3", "scam", "Scan to join a prize group", "q3.png", "2@kT9vXw3mQ7sLrB1nYpZ5cHd8FgJ0aEuRiOx,Vb6NmKq2WtSyPzLc4XhDj7Gf,Ae5RuTi9OpQs3DkF"),
  shot("Q4", "genuine", "Counter code at a grocery shop", "q4.png", "00020101021126330012org.npci.upi0113saikirana@sbi5204541153033565802IN5917SAI KIRANA STORES6004PUNE6304A1B2"),
  shot("Q5", "genuine", "Passport office notice", "q5.png", "https://www.passportindia.gov.in"),
  shot("Q6", "genuine", "Hospital canteen bill with the amount set", "q6.png", "upi://pay?pa=canteen.sahyog@sbi&pn=Sahyog%20Hospital%20Canteen&am=180.00&cu=INR&tn=Bill%20214"),
];
