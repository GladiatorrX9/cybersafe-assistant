/**
 * Official rules the agent can look up. Each entry was read at its source on 26 December 2026.
 * The wording here is ours. The link is the source.
 */
export interface Rule {
  id: string;
  title: string;
  text: string;
  source: string;
  url: string;
  tags: string;
}

const RBI_2027 = "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13543";
const BEAWARE = "https://www.rbi.org.in/commonperson/Upload/english/Content/PDFs/English%20BEAWARE.pdf";

export const RULES: Rule[] = [
  {
    id: "no_digital_arrest",
    title: "There is no 'digital arrest' in Indian law",
    text: "The Prime Minister said on 27 October 2024 that no system like digital arrest exists in the law and that it is a fraud. The advice is to stop, think, then act: call 1930, report on cybercrime.gov.in, tell family and police, and keep the evidence.",
    source: "PIB, 27 October 2024",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2068606&reg=48&lang=2",
    tags: "digital arrest police cbi ed customs court warrant video call skype whatsapp judge arrest narcotics ncb",
  },
  {
    id: "fake_officer_calls",
    title: "Fake police, CBI, NCB and RBI calls",
    text: "The Home Ministry describes callers who say a parcel holds drugs or fake passports, or that a relative is in custody, then demand money to close the case. Victims are kept on video calls with people in uniform in fake offices until they pay.",
    source: "PIB, Ministry of Home Affairs, 14 May 2024",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2020570",
    tags: "parcel courier fedex drugs passport cbi ncb police rbi custody relative accident video call uniform money laundering case settle verification",
  },
  {
    id: "report_1930",
    title: "Report lost money to 1930 straight away",
    text: "1930 and cybercrime.gov.in feed a system linked to banks that can hold stolen money before it is withdrawn. Up to 30 June 2026 it had saved more than Rs 11,158 crore across more than 32.80 lakh complaints. Speed matters because the hold only works on money that has not left yet.",
    source: "PIB, Ministry of Home Affairs, 22 July 2026",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&reg=48&lang=2",
    tags: "1930 helpline report complaint ncrp cybercrime portal money lost paid sent hold freeze lien golden hour recover",
  },
  {
    id: "what_1930_asks",
    title: "What to keep ready for the 1930 call",
    text: "Your mobile number, the bank or wallet the money left from, the account, wallet or UPI ID, the transaction ID and date, the card number if card details were used, and screenshots. You get an acknowledgement number. Use it to finish the complaint on cybercrime.gov.in, which the instructions say must be done within 24 hours.",
    source: "I4C instructions for citizens (they show the older number 155260, now replaced by 1930)",
    url: "https://nicdc.in/images/instructions_citizenreportingcyberfrauds_nw.pdf",
    tags: "1930 call details transaction id utr screenshots acknowledgement 24 hours complaint script evidence",
  },
  {
    id: "money_restoration",
    title: "Getting held money back",
    text: "Since April 2026 the cybercrime system has a Money Restoration Module for returning held money to victims and a Grievance Redressal Module for accounts frozen by mistake.",
    source: "PIB, Ministry of Home Affairs, 28 July 2026",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290377&reg=48&lang=2",
    tags: "refund restore held lien recovered frozen account money back",
  },
  {
    id: "rbi_until_2026",
    title: "Bank liability for payments made up to 31 December 2026",
    text: "If the fraud came from a breach that was neither the bank's nor the customer's fault, the customer owes nothing when they tell the bank within 3 working days, and a capped amount within 4 to 7 working days. If the customer shared payment details, they carry the loss until they report it, and the bank carries what happens after. The bank must decide within 90 days, and it has to prove the customer was liable.",
    source: "RBI circular, 6 July 2017",
    url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11040",
    tags: "bank liability unauthorised transaction three working days zero liability 90 days otp shared card upi netbanking refund",
  },
  {
    id: "rbi_from_2027",
    title: "Bank liability for payments made from 1 January 2027",
    text: "New RBI directions count a payment made under pressure or through deception as a fraudulent transaction. The customer owes nothing if the bank was at fault, or if a third-party breach is reported to the bank within 5 calendar days. The bank must decide within 45 days, or 60 for payments abroad, and it has to prove the customer was liable.",
    source: "RBI/2026-27/167, 24 June 2026",
    url: RBI_2027,
    tags: "2027 bank liability five calendar days coercion duress fraud zero liability 45 days new rule",
  },
  {
    id: "rbi_compensation_2027",
    title: "RBI compensation for small frauds from 1 January 2027",
    text: "For a genuine fraud loss of up to Rs 50,000, an individual can get 85% of the net loss, up to Rs 25,000, once in a lifetime. The fraud must be reported to the bank and to 1930 or cybercrime.gov.in within 5 calendar days. It covers payments made on or after 1 January 2027, for one year.",
    source: "RBI/2026-27/167, 24 June 2026",
    url: RBI_2027,
    tags: "compensation 25000 50000 85% small fraud five days 2027 refund individual",
  },
  {
    id: "ombudsman",
    title: "If the bank does not help",
    text: "Complain to the bank first. If it has not replied within 30 days, or the reply does not settle it, you can go to the RBI Ombudsman at cms.rbi.org.in, free of charge, within 90 days after that.",
    source: "RBI Integrated Ombudsman Scheme 2026, FAQs",
    url: "https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/RBIOS01072026.pdf",
    tags: "bank refused no reply ombudsman 30 days escalate complaint reject",
  },
  {
    id: "bank_in_domain",
    title: "Real bank websites end in .bank.in",
    text: "RBI told every bank to move its website to a .bank.in address by 31 October 2025. A link that names a bank and ends in anything else deserves suspicion.",
    source: "RBI/2025-26/28, 22 April 2025",
    url: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12837",
    tags: "bank website link domain kyc netbanking login url bank.in phishing",
  },
  {
    id: "calls_1600",
    title: "Banks call from numbers that start with 1600",
    text: "TRAI told commercial banks to use 1600-series numbers for service and transaction calls by 1 January 2026, and other lenders by 1 March 2026. The 140 series is for promotional calls. A caller from an ordinary mobile number who says they are your bank deserves suspicion.",
    source: "TRAI press release 135 of 2025",
    url: "https://trai.gov.in/sites/default/files/2025-11/PR_No.135of2025.pdf",
    tags: "phone call bank number 1600 140 mobile number caller customer care nbfc loan",
  },
  {
    id: "sms_suffix",
    title: "Letters at the end of an SMS sender name",
    text: "Business SMS sender names carry a letter for the kind of message: S for service, T for transaction, G for government, and a separate letter for promotions. Senders may not use ordinary 10-digit numbers for telemarketing.",
    source: "TRAI press release 11 of 2025",
    url: "https://cms.trai.gov.in/sites/default/files/2025-02/PR_No.11of2025.pdf",
    tags: "sms sender header suffix message bank text",
  },
  {
    id: "upi_pin",
    title: "You never enter a PIN or scan a code to receive money",
    text: "RBI's booklet says there is no need to enter a PIN or password anywhere to receive money, and to never scan a QR code to receive it. Being asked for a PIN means money is leaving.",
    source: "RBI BE(A)WARE booklet, pages 5 and 11",
    url: BEAWARE,
    tags: "upi pin receive money qr code scan refund cashback olx buyer collect request prize",
  },
  {
    id: "otp_screen_share",
    title: "Nobody genuine asks for an OTP or your screen",
    text: "RBI's booklet says banks, RBI and any genuine company never ask for an OTP, PIN or password. It says to install screen-sharing apps only when a company's official toll-free number advises it, and never to install apps at the request of someone you don't know.",
    source: "RBI BE(A)WARE booklet, pages 4, 6 and 8",
    url: BEAWARE,
    tags: "otp pin password cvv anydesk teamviewer screen share remote access app install kyc support",
  },
  {
    id: "fake_customer_care",
    title: "Customer care numbers in search results can be fake",
    text: "RBI's booklet says to take customer care numbers from the company's official website, not from search results, and that customer care numbers are never mobile numbers.",
    source: "RBI BE(A)WARE booklet, page 10",
    url: BEAWARE,
    tags: "customer care helpline number google search refund support mobile number",
  },
  {
    id: "malicious_apk",
    title: "Fake challan and KYC apps sent as APK files",
    text: "CERT-In warns about files such as RTO Challan.apk that read SMS and OTPs. If one was installed: turn off mobile data and Wi-Fi, uninstall it and anything unfamiliar, scan the phone, change passwords and the UPI PIN from a clean phone, check statements, tell the bank, and report to 1930 or cybercrime.gov.in.",
    source: "CERT-In advisory CICA-2026-3492, 17 March 2026",
    url: "https://www.cert-in.org.in/s2cMainServlet?pageid=PUBADV01&CACODE=CICA-2026-3492",
    tags: "apk app install file challan rto kyc wedding invitation malware android sms permission whatsapp traffic fine",
  },
  {
    id: "investment_signs",
    title: "Signs of a fake investment",
    text: "The Department of Telecommunications lists these signs: paying into personal accounts or UPI IDs, high returns with little risk, profit screenshots, and APK files or links to platforms that aren't registered.",
    source: "DoT Sanchar Saathi, investment scam sheet",
    url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/InvestmentScam.pdf",
    tags: "investment trading stock ipo crypto returns profit telegram group whatsapp guaranteed withdrawal tax fee",
  },
  {
    id: "sebi_valid_upi",
    title: "Registered brokers and funds have @valid UPI IDs",
    text: "SEBI-registered brokers and mutual funds have UPI IDs with '@valid' followed by the bank's name, such as name.brk@validhdfc. SEBI Check tells you whether an account or UPI ID belongs to a registered firm. It is an extra payment option, so another ID is a reason to check and not proof of fraud.",
    source: "SEBI press release 64/2025, 1 October 2025",
    url: "https://www.sebi.gov.in/sebi_data/attachdocs/oct-2025/1759322811695.pdf",
    tags: "sebi broker mutual fund investment upi valid handle stock trading demat",
  },
  {
    id: "job_signs",
    title: "Signs of a fake job",
    text: "The Department of Telecommunications lists requests for money or bank details and emails from free or unofficial domains as signs of a fake job offer.",
    source: "DoT Sanchar Saathi, fake job sheet",
    url: "https://sancharsaathi.gov.in/SancharSaathiDocuments/KeepYourselfAwareDocuments/FakeJobCalls.pdf",
    tags: "job work from home task telegram rating review like youtube part time salary registration fee deposit prepaid",
  },
  {
    id: "chakshu",
    title: "Report a suspicious call or message when no money was lost",
    text: "Chakshu on the Sanchar Saathi portal takes reports of suspected fraud by call, SMS or WhatsApp. It is not for cases where money was lost. Those go to 1930 or cybercrime.gov.in.",
    source: "DoT Sanchar Saathi",
    url: "https://www.sancharsaathi.gov.in/",
    tags: "report number spam suspicious message whatsapp call no money lost block chakshu",
  },
];

export const ruleById = (id: string) => RULES.find((r) => r.id === id);

const words = (s: string) => s.toLowerCase().match(/[a-z0-9.@%]+/g) ?? [];
const DOCS = RULES.map((r) => ({ rule: r, terms: [...words(r.tags), ...words(r.tags), ...words(r.title), ...words(r.title), ...words(r.text)] }));
const AVG = DOCS.reduce((n, d) => n + d.terms.length, 0) / DOCS.length;

/** Plain BM25 keyword search. There are 20 short entries, so nothing heavier is needed. */
export function searchRules(query: string, limit = 4): Rule[] {
  const q = [...new Set(words(query))].filter((w) => w.length > 2);
  return DOCS.map(({ rule, terms }) => {
    let score = 0;
    for (const w of q) {
      const tf = terms.filter((t) => t === w).length;
      if (!tf) continue;
      const df = DOCS.filter((d) => d.terms.includes(w)).length;
      const idf = Math.log(1 + (DOCS.length - df + 0.5) / (df + 0.5));
      score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * terms.length) / AVG));
    }
    return { rule, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.rule);
}
