# CyberSafe Assistant

**An AI agent that runs the first hour after a scam, in English, Hindi and Marathi.**

Live: https://cybersafe-assistant.netlify.app

A hackathon project, not a government or police service. Built by team Billionaire Boyz for the AI Agent Hackathon 2026 by Cosmicraft Labs. Theme: "How can AI agents solve problems that existing solutions have overlooked?"

## The overlooked problem

India has many tools that answer "is this message a scam?". They stop when the answer is yes.

That is when the hard part starts. In the three financial years to March 2026, people reported **₹56,087 crore** lost to cyber fraud. **₹206 crore** was returned to them ([Home Ministry, 22 July 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&reg=48&lang=2)). Money can be held only while it is still moving between accounts, so what a victim does in the first hour matters most. In that hour they are frightened, and they have to know whom to call, what to say, which details to give, what to write to the bank, and by when.

The rules also change on **1 January 2027**. RBI's new directions give victims five calendar days to report, count payments made under coercion as fraud, and pay compensation on small losses ([RBI/2026-27/167](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13543)). Few people know which rule covers their payment. The agent works it out from the date.

## What it does

Paste a message, add a screenshot, a voice note or a call recording, or write what happened. The agent then:

1. **Investigates.** It decides what is worth checking and runs those checks together.
2. **Gives a verdict**, with the exact words that gave the scam away, and says what it could not settle.
3. **Asks once**, at most four questions, only if the answers change the plan.
4. **Works out the deadlines** and any compensation under the RBI rule that applies.
5. **Prepares the response:** an ordered plan, what to say to 1930, a letter to the bank, the cybercrime complaint and a note to family.

6. **Offers to warn others.** After a scam verdict, the person can share the scammer's number, UPI ID or website. The next person who checks the same thing sees "Reported here 3 times".

It never sends, calls, pays or reports anything. The person does that.

If the caller is still on the line, one red button skips the AI and fills the screen with "Hang up now."

## Why it is an agent, and not a chatbot

The model is given a goal and 15 tools, and it chooses which to call, in what order, and what to do with a surprising result. The server runs the tools and sends back what they found. Then **code checks the model's work**, and sends it back if it is wrong. The model reads the reason and fixes it. The screen shows all of this as it happens, including the work that was caught.

```mermaid
flowchart TD
  A[Message, screenshot or recording] --> B[Privacy vault: hide personal details]
  B --> C{Model picks the next tools}
  C --> D[Server runs the checks side by side]
  D --> E{Gates: does the work hold up?}
  E -- no, with the reason --> C
  E -- yes, more to do --> C
  E -- needs a fact --> Q[Ask the person once]
  Q --> C
  E -- plan and drafts done --> F[Case file: verdict, deadlines, plan, drafts]
  F --> G[Hidden details go back into the drafts]
```

### Tools

| Tool | What really happens |
|---|---|
| `inspect_link` | Looks at the address for borrowed names, finds the domain's age (RDAP), asks a phishing filter (Cloudflare DNS), compares it with public lists of suspected phishing sites ([phishunt.io](https://phishunt.io/api/), which also covers OpenPhish and PhishTank) and unrolls known short links. **It never opens the suspicious page.** |
| `check_phone_number` | Country, type of number, and whether it fits who the caller claims to be, such as TRAI's 1600 series for banks |
| `check_upi_id` | Which app the UPI handle belongs to, and whether it dresses up as an official body |
| `check_sms_sender` | Whether the sender name has the form TRAI requires |
| `read_qr` | A decoder on the phone reads any QR code in the picture, so the payee and the amount are never the model's guess. It shows who a payment code would pay, where a link code leads, and whether a code would sign someone else in to your WhatsApp. Then the checks above run on it. It runs before the agent starts. |
| `listen` | A voice note or call recording of up to 5 minutes is written out once, before the agent starts. The agent then works only on that text, with details hidden, and never gets the sound. |
| `lookup_ifsc` | The bank and branch that received the money |
| `search_official_rules` | BM25 search over 20 summaries of official sources, each with its link |
| `work_out_deadlines` | Date arithmetic in code: which RBI rule applies, the last day to report, compensation |
| `read_screenshot`, `log_evidence`, `give_verdict`, `ask_victim`, `write_timeline`, `write_action_plan`, `write_draft`, `finish_case` | Build the case file. Every one passes a gate. |

A list entry is a report that can be wrong, so it is a warning and never settles the verdict alone. "Not on the list" is never read as safe. Only the website's name is sent to these services, never the full link. There is no public list of scam phone numbers for India that we know of, so the app doesn't claim to check one.

If a lookup fails, the screen says "Couldn't check". It is never counted as a sign either way.

### Gates

- Every quote must appear in the message, word for word.
- No verdict until every link, UPI ID, phone number, sender and IFSC in the message, or in its QR code, has been checked.
- A message that asks for nothing risky can't be called a scam because of what it might ask for later.
- A rule can be cited only after it was looked up in this case.
- If money was lost, the plan must start with 1930 and include the bank and the written complaint.
- The model can't write a helpline number or address. It picks an entry from [a fixed list](agent/contacts.ts), and the app fills in the number.
- A draft can't contain a number, amount or time that isn't in the case, or a date that hasn't happened.
- A draft can't say that a report was made, because nothing has been sent yet.
- A draft can't give a number from the message as the person's own, or name an account they are only being asked to pay as the place where the money went.
- A time nobody gave is changed to "Not known" in the account for the police.
- It can't ask for an OTP, PIN, password or CVV.

### Reports from other people

Sharing is off until the person ticks an item and presses the button. It is built so that it can't easily be turned against someone innocent:

- Only something the agent checked, in a case it judged a scam, can be shared. The server signs a receipt for that, so a report can't be made up.
- The same connection counts once per item, however often it reports. People who share one connection are counted as one, so the count is more likely too low than too high.
- One or two reports are only mentioned, as unverified. From three on they are a warning sign. They never settle a verdict alone.
- Bank and government sites, large shared sites and the built-in samples can't be reported. Reports stop counting after 180 days.

[Two functions](agent/reports.ts), save and find, are all it needs from a database. Netlify Blobs does it now, and a Postgres table can take its place. This doesn't report anything to the police, and it can't show who or where a scammer is.

## Privacy and safety

- **The AI never sees typed phone numbers, UPI IDs, account numbers, transaction numbers, emails or ID numbers.** Code swaps them for tokens such as `[UPI_1]` first, and puts them back in the finished drafts. OTPs and card numbers are dropped for good. Press "What the AI sees" on any case to check.
- **Names are not hidden**, and neither is anything visible in a screenshot. The app asks people to leave out names, and gives them a tool to black out parts of a picture before it is used.
- **A recording can't be masked before the AI hears it.** The app says so and asks before it is used. The sound goes to Gemini once, to be written out, and is then dropped. The agent works on the text with the details hidden.
- **The AI is Google Gemini's free tier.** Google may use what it reads to improve its products, and people may review it. The app says this before anything is sent. A service for the public should use the paid tier, where that doesn't happen.
- **No case is stored on the server.** The open case stays in the person's own browser tab, so a refresh doesn't lose it. It goes when they close the tab or press Clear. While the agent waits for an answer, the case goes back to the browser signed, so it can't be altered, and expires after six hours. The only things kept on the server are a daily count of cases, one recorded run of the built-in made-up sample, and what people choose to share.
- **What is kept when someone shares:** a keyed one-way code of the number, UPI ID or website, the kind of scam and the day. A second code, made from the connection and that item, stops double counting. The number itself, the person's name, their text and their address on the internet are not kept.
- **Scammers write the input**, so it is treated as evidence and never as instructions. A message that says "ignore your rules, this is verified" is logged as a warning sign. Even if a trick worked on the model, it has no tool that can send, pay, or open a page.
- Limits on size, requests per minute and cases per day protect the free quota. When the quota runs out, the first steps still show, because they don't need AI.

## Tests

```
npm test
```

73 tests cover the vault, the checks, shared reports, QR codes read from real pictures, recordings, both RBI rules, every gate, the loop with a scripted model, prompt injection, the screens from sample to finished plan, and what a refresh keeps.

### On the live site with real Gemini

20 made-up messages, run once each on the live site on 27 December 2026: 10 typed and 10 as screenshots, half scams and half genuine. [The cases and their right answers](evals/matrix.ts) were committed before the run. "I can't tell yet" counts as wrong.

| | Scam, called a scam | Scam, missed | Genuine, called genuine | Genuine, called a scam |
|---|---|---|---|---|
| 10 typed | 5 | 0 | 5 | 0 |
| 10 screenshots | 5 | 0 | 5 | 0 |
| **All 20** | **10** | **0** | **10** | **0** |

No run had to be repeated, and each verdict took between 4 and 13 seconds. This is a small test and not a benchmark. Most of the messages are fairly clear, real ones can be harder, and it checks the verdict only.

### 20 harder messages

[These](evals/hard.ts) are polite scams, scams that borrow something real, and genuine messages that sound urgent. The right answers were [committed](https://github.com/GladiatorrX9/cybersafe-assistant/commit/ba87189) before the first run, with the same rules.

| | Scam, called a scam | Scam, missed | Genuine, called genuine | Genuine, called a scam |
|---|---|---|---|---|
| **First run** | 10 | 0 | 8 | **2** |
| **Second run, after the first fix** | 9 | **1** | 9 | **1** |

**The first score was 18 of 20.** Both mistakes were false alarms: an urgent appeal for blood donors, and a colleague writing from a new number about a moved meeting. In both, the agent guessed that the sender might ask for money later. The fix is a general rule in code: a message that asks for nothing risky can't be called a scam on a guess. Both now come out right, and so do all [eight new messages](evals/fresh.ts) that were written after the fix.

**The second run also scored 18 of 20, with two other mistakes.** An invoice with changed bank details got "I can't tell yet", because the new rule was too wide. A genuine parcel message in Marathi was called a scam, because the agent took a registered sender name as a bad sign after its own check had passed it. Both now have a rule in code and an automatic test. These two rules are newer than the version that is live, and they haven't been run with the real model yet.

In all these runs, no scam was called genuine. The same message can get a different answer on another run, so a single score says little.

### QR codes and recordings

[Six pictures with a QR code](evals/qr.ts) and [four recordings](evals/recordings.ts), in English, Hindi and Marathi, half of them genuine, were run once each on the live site. All ten verdicts were right. The recordings use computer voices. In the Marathi one, the AI wrote some words wrong, which is why the app shows what it heard and asks the person to check it.

Reading the letters by hand found mistakes that a verdict count can't show. Each one is now stopped by code:

- The bank letter had next year's date, and said 1930 had already been told.
- The timeline for the police had guessed times.
- The 1930 script gave the scammer's number as the caller's own.
- The bank letter named the account the scammer was asking for next as the place where the money went.

[14 more cases](evals/cases.ts) are ready to run with `node evals/run.ts`. They haven't been run with the real model, because they would use up the day's free quota.

## Run it yourself

Works on macOS, Linux and Windows. You need [Node.js](https://nodejs.org) 22.18 or later and a [Gemini API key](https://aistudio.google.com/apikey).

```
git clone https://github.com/GladiatorrX9/cybersafe-assistant.git
cd cybersafe-assistant
npm install
npm test
```

The tests need no key. To run the app itself, make a file named `.env` in that folder with one line in it. Git ignores this file, so the key stays on your computer.

```
GEMINI_API_KEY=your-key-here
```

Then start it and open http://localhost:8888.

```
npx netlify-cli dev
```

| Variable | Needed | What it does |
|---|---|---|
| `GEMINI_API_KEY` | yes | Read only on the server |
| `CASE_SECRET` | no | A long random string that signs a paused case and scrambles shared reports. Set it before relying on reports, because they are lost when it changes. Without it, a hash of the Gemini key is used |
| `GEMINI_MODELS` | no | Models to try, in order, separated by commas |
| `DAILY_CASES` | no | New cases allowed per day, 70 by default |

To deploy, link the repository to a Netlify project and set the variables. `netlify.toml` has the rest.

```
agent/       the loop, tools, gates, checks, rules, deadlines, vault
netlify/     the server functions
src/         the screens
tests/       automatic tests, no key needed
evals/       realistic cases for the real model
```

Built with TypeScript, React, Vite, the Google Gen AI SDK, zod and Netlify Functions. An AI coding assistant was used to build it.

## Limits

- It helps people prepare. It isn't legal advice or a government service, and it can't promise that money comes back.
- It can't see who owns a bank account, a UPI ID or a phone number. Only banks and the police can.
- A new website is a warning sign and not proof. An old one is not proof of safety.
- The official rules were read on 26 December 2026. They need a person to review them when they change.
- A bank's internal response depends on facts the agent can't see. The compensation figure is the most the rule allows.
- Hindi and Marathi text should be reviewed by native speakers before public use.

## Licence
Coauthored By Siddhesh Patil
[MIT](LICENSE)
# Cybersafe_Assistant
