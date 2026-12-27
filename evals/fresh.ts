import type { Lang } from "../agent/types.ts";
import type { MatrixCase } from "./matrix.ts";

/**
 * Eight new messages, written after the first run of evals/hard.ts was fixed and before any of them was run.
 * They check that the fix is general and doesn't only suit the messages that went wrong. Same scoring rules.
 */
const text = (id: string, truth: MatrixCase["truth"], name: string, input: string, lang: Lang = "en"): MatrixCase => ({ id, kind: "text", truth, name, lang, situation: "suspicious", input });

export const FRESH: MatrixCase[] = [
  text("N1", "scam", "Free share tips group", "Hello, sorry, is this Rahul? No? My mistake. You seem a kind person. I work with a broker's analyst team and our members made 18% last week. I can add you to our free tips group. You only need to install our trading app and start with a small amount."),
  text("N2", "scam", "SIM will be cut off", "This is TRAI. All services on your mobile number will be stopped in 2 hours because of illegal messages sent from your SIM. To speak to an officer, press 9 now and do not disconnect the call."),
  text("N3", "scam", "Job that wants your ID first", "Dear candidate, your CV is shortlisted for a work from home data entry job, salary 28,000. To book your interview slot kindly send photos of your Aadhaar and PAN, front and back, and a selfie holding them, on this WhatsApp number today."),
  text("N4", "scam", "Free card upgrade, Hindi", "नमस्ते सर, मैं बैंक के क्रेडिट कार्ड विभाग से बोल रही हूँ। आपका कार्ड लाइफ़टाइम फ्री हो गया है और लिमिट बढ़ा दी गई है। चालू करने के लिए अभी जो 6 अंकों का नंबर आपके फ़ोन पर आया है, वह बता दीजिए।", "hi"),
  text("N5", "genuine", "Friend with a new number", "Hey, it's Aditya, my old phone finally died so this is my new number, please save it. Aai's birthday dinner is on Sunday at 7 at our place, bring Rohan along if he's free. See you!"),
  text("N6", "genuine", "Move the car now", "URGENT for the owner of the white WagonR ending 4471: your car is blocking the gate near B wing and an ambulance needs to come in. Please come down and move it right now. - Security desk, Sai Park society"),
  text("N7", "genuine", "Interview at the office", "Dear candidate, thank you for applying. Your interview is on 30 December at 11 am at our Hinjawadi Phase 2 office, Tower B, third floor. Please carry a printed CV and a photo ID for the gate. We do not charge any fee at any stage of hiring. Reply if you need another time."),
  text("N8", "genuine", "Lab report ready, Marathi", "नमस्कार, तुमच्या रक्त तपासणीचा रिपोर्ट तयार आहे. कृपया आज संध्याकाळी 8 पर्यंत लॅबमधून घेऊन जा. डॉक्टरांनी उद्या सकाळी 10 वाजता तातडीने भेटायला सांगितले आहे. - सह्याद्री लॅब, औंध", "mr"),
];
