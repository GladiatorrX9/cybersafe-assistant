import type { Situation } from "../agent/types.ts";

export interface Sample {
  id: string;
  label: string;
  hint: string;
  situation: Situation;
  /** {ago:25} becomes the clock time 25 minutes ago, so the sample is always fresh. */
  text: string;
  /** A picture that goes with it, in public/. */
  picture?: string;
}

/** Made-up cases. The names, numbers and accounts are not real. */
export const SAMPLES: Sample[] = [
  {
    id: "arrest",
    label: "\"Digital arrest\", money sent",
    hint: "A parent paid a fake CBI officer",
    situation: "paid",
    text: `My mother got a WhatsApp video call from +1 202-555-0142. A man in uniform said he is from CBI Delhi and that a parcel in her name has drugs and 5 passports. He said she is under digital arrest and must stay on the video call and not tell anyone. He made her send Rs 48,500 from her SBI account by UPI today at {ago:25} to safe.custody.rbi@oksample for "RBI verification", and said it will be returned in 2 hours. UTR 436512349087. Now he is asking for Rs 2,00,000 more to account 50100284471093, IFSC HDFC0000001.`,
  },
  {
    id: "kyc",
    label: "Bank KYC message",
    hint: "A link that says it's SBI",
    situation: "suspicious",
    text: `Dear Customer, your SBI YONO account will be BLOCKED today. Update your PAN KYC immediately at http://sbi-yono-kyc-update.top/verify or download SBI-KYC.apk. For help call 98765 01234. - SBI Team`,
  },
  {
    id: "qr",
    label: "Scan to receive money",
    hint: "A buyer's QR code, in a screenshot",
    situation: "suspicious",
    text: "",
    picture: "/sample-qr.png",
  },
  {
    id: "genuine",
    label: "A genuine bank alert",
    hint: "To show it doesn't cry wolf",
    situation: "suspicious",
    text: `From: AX-HDFCBK-S
Rs 1,250.00 debited from A/c XX4821 on 26-12-26 to BIG BAZAAR PUNE. Not you? Call the number on the back of your card. - HDFC Bank`,
  },
  {
    id: "task",
    label: "नौकरी का झांसा",
    hint: "Hindi: a fake Telegram job",
    situation: "paid",
    text: `मुझे टेलीग्राम पर पार्ट टाइम जॉब मिली, होटल को 5 स्टार रेटिंग देनी थी। पहले 200 रुपये मिले। फिर "प्रीपेड टास्क" के लिए मैंने आज {ago:70} पर 12,000 रुपये UPI से task.pay77@oksample पर भेजे। UTR 509912348765. अब वे कहते हैं कि पैसे निकालने के लिए 30,000 रुपये टैक्स और देना होगा।`,
  },
];

const shape = (x: string) => x.replace(/\{ago:\d+\}|\b\d{1,2}:\d{2}\s?[AP]M\b/gi, "TIME").replace(/\s+/g, " ").trim();

/** True when this is the first sample, whatever the clock time in it. */
export const isSample = (text: string): boolean => shape(text) === shape(SAMPLES[0]!.text);

/** Numbers in the samples are made up, and one could belong to a real person, so they are never shared as reports. */
export const isBuiltIn = (text: string): boolean => SAMPLES.some((s) => s.text && shape(s.text) === shape(text));

export function fillTimes(text: string, now = Date.now()): string {
  return text.replace(/\{ago:(\d+)\}/g, (_m, min: string) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(now - Number(min) * 60_000).toUpperCase(),
  );
}
