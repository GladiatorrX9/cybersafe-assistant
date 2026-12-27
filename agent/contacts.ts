/**
 * The only phone numbers and websites the agent may put in a plan.
 * The model picks an id. It never writes a number itself, so it cannot invent a helpline.
 */
export interface Contact {
  id: string;
  name: string;
  tel?: string;
  url?: string;
  note: string;
  source: string;
}

export const CONTACTS: Contact[] = [
  {
    id: "helpline_1930",
    name: "Cybercrime helpline 1930",
    tel: "1930",
    note: "For money already lost. Operators ask banks to hold the money while it is still moving.",
    source: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&reg=48&lang=2",
  },
  {
    id: "ncrp",
    name: "National Cyber Crime Reporting Portal",
    url: "https://cybercrime.gov.in",
    note: "File the written complaint and keep the acknowledgement number.",
    source: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&reg=48&lang=2",
  },
  {
    id: "your_bank",
    name: "Your bank's fraud desk",
    note: "Use the number printed on your card or shown inside your bank's app. Don't take it from a search result.",
    source: "https://www.rbi.org.in/commonperson/Upload/english/Content/PDFs/English%20BEAWARE.pdf",
  },
  {
    id: "chakshu",
    name: "Chakshu on Sanchar Saathi",
    url: "https://sancharsaathi.gov.in",
    note: "For suspicious calls and messages when no money was lost.",
    source: "https://www.sancharsaathi.gov.in/",
  },
  {
    id: "rbi_ombudsman",
    name: "RBI Ombudsman",
    url: "https://cms.rbi.org.in",
    note: "If your bank hasn't replied in 30 days, or its reply doesn't settle the matter.",
    source: "https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/RBIOS01072026.pdf",
  },
  {
    id: "sebi_check",
    name: "SEBI Check",
    url: "https://siportal.sebi.gov.in/intermediary/sebi-check",
    note: "Checks whether a bank account or UPI ID belongs to a registered broker or fund.",
    source: "https://www.sebi.gov.in/sebi_data/attachdocs/oct-2025/1759322811695.pdf",
  },
  {
    id: "emergency_112",
    name: "Emergency 112",
    tel: "112",
    note: "If anyone is in physical danger.",
    source: "https://112.gov.in",
  },
  {
    id: "tele_manas",
    name: "Tele-MANAS 14416",
    tel: "14416",
    note: "Free mental health support, day and night.",
    source: "https://telemanas.mohfw.gov.in",
  },
];

export const CONTACT_IDS = CONTACTS.map((c) => c.id);
export const contactById = (id: string | null) => CONTACTS.find((c) => c.id === id) ?? null;
