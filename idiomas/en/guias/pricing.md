---
etiquetas: [sales, pricing, proposal]
actualizado: 2026-10-06
---

# Pricing guide: how much to charge for an AI system or an automation

Reply in the user's language.

For anyone who sells services to small and mid-size businesses and gets stuck on the question "I don't know how much to charge". `/proposal` uses it to go from a diagnosis to three options with a price. It's also good to read before a meeting where they'll ask "and how much does that cost?". Amounts are in Colombian pesos (COP) unless another currency is stated.

What this guide says has two different parts:

- The method is stable. It works the same in 2026 as in 2029.
- The ranges are a dated snapshot. They are a reference, not truth. Each figure carries a source and a date; if they are more than six months old, verify them with `/learn` before using them.

Read [[diagnostico]] first: without a diagnosis there is no price, only guessing.

---

## 1. Five ideas that change how you charge

1. You charge for the decision you help make, not for the hours you sit. The client doesn't buy a bot. They buy not losing orders at 9 at night. If you charge by the hour, the client pays more when you're slower. That makes no sense for anyone.
2. Both of you calculate the value, in the meeting, with the client's numbers. A value you invented at home is no good for negotiating. A value the client said out loud ("we lose about 50 orders a month") is.
3. Installation plus monthly fee. The installation pays for the build and the go-live. The monthly fee pays for it to keep working: monitoring, adjustments, support, small improvements. Separate, with different names, always.
4. Three options with different scopes. Not the same thing at three prices. Three sizes of problem solved. That way the client decides how much problem they want to solve, not whether to hire you.
5. If you don't believe in your price, nobody will. The price is said in the same voice you use to tell the time. That's what this method is for: so you reach the figure by a path you can explain in two minutes.

---

## 2. The method in seven steps

### Step 1. Measure the problem in hours and in money

With the data from the diagnosis, fill in this calculation. Mark each datum as confirmed (the client said it or you saw it), estimated (you calculated it with a reasonable assumption) or pending (you don't have it).

Three typical sources of value:

- People's time. `hours per month × real cost per hour`. The real cost per hour is not the salary divided by the hours. In Colombia the employer pays between 48% and 58% on top of the agreed salary in benefits, social security and payroll contributions (source: Buk and Aleluya, labor cost guides 2026). Quick rule: `monthly salary × 1.5 ÷ 180 hours`. With the 2026 minimum wage (COP 1,750,905, Decrees 1469 and 1470 of 2025) that gives about COP 14,600 per hour.
- Lost sales. `cases lost per month × average ticket × contribution margin`. Use margin, never gross sales. A sale of COP 45,000 at a 35% margin is worth COP 15,750 to the owner, not 45,000.
- Errors. `errors per month × cost of each error` (rework, return, lost customer).

Rules:

- Don't count twice. If you already counted the hours of the person who writes down orders, don't also add "avoided hire" for that same person.
- Whatever you can't support goes apart, in a section called "Escenario favorable" (favorable scenario). It's mentioned, not charged.
- Without the client's figures, the value stays "pendiente de validar" (pending validation) and the proposal is delivered with that mark.

### Step 2. Calculate the conservative value of the first year

```
Adjusted monthly value = sum of (monthly value of each source × confidence factor)
   confidence factor: confirmed 1.0 · estimated 0.6 · assumed 0.3

Effective months = 12 − months of implementation − 1 month of adoption

Year 1 value (V) = Adjusted monthly value × effective months
```

The confidence factor is deliberately harsh. It's better for the client to discover they gained more than you promised than the opposite.

### Step 3. Calculate your floor

The floor is the least you can charge without losing money or motivation.

```
Floor = (estimated hours of work × your target rate) × 1.2 + third-party costs during delivery
```

- Your target rate already includes your profit. Reference for Latin America in 2026: USD 30 to 50 per hour at entry level, USD 50 to 90 at mid level (see section 3). If you're starting out and need cases, you can lower the rate, but never the floor below your costs.
- The 1.2 is the reserve: in automation there is always an integration that didn't behave as the documentation promised.
- Third-party costs during delivery: WhatsApp test numbers, a test server, model tokens. After launch those costs go in the client's name (step 5).

### Step 4. Find the price corridor

```
Installation corridor = between 10% and 20% of V
```

This proportion comes from value-based consulting practice: the client should feel they receive about five to ten times what they pay (sources: Orb, "Value-based pricing formula", and Demand Curve, "Set a price, defend value", consulted on 2026-10-06; Alan Weiss, "Value-Based Fees", on no longer charging for time).

Four cases:

- The floor falls inside the corridor: perfect. Quote in the upper half of the corridor if the client is in a hurry or the risk is yours.
- The floor is below the corridor: quote inside the corridor, not at the floor. Charging the floor when the value is high is giving work away and, worse, makes the client distrust (section 5).
- The floor is above 20% of V: reduce the scope until it fits, or split the project into modules and start with the one of highest value. If it still doesn't fit, say "this isn't for you yet" and explain why. That sells more than forcing it.
- You don't have V because data is missing: quote a short paid diagnosis, or deliver the proposal with "pendiente de validar" and a date to get the data.

Final check: `V ÷ total year 1 investment` (installation plus 11 monthly fees plus third parties). If it comes to less than 3, the client will find it hard to decide. If it's 5 or more, the decision is easy.

### Step 5. Separate installation, monthly fee and third parties

- Installation (one-time payment, by milestones): build, integrations, tests, training, go-live.
- Monthly maintenance fee: so it keeps working as agreed. Monitoring, fixes, small adjustments of prompts or rules, support through a defined channel and schedule, backups. Reference: between 5% and 15% of the installation per month; in the 2026 market, managed plans in Colombia range between COP 390,000 and 1,350,000 per month (section 3). If you sell your own product (your own CRM, for example), the monthly fee includes the license.
- Third-party costs: WhatsApp API (Meta), model tokens, server, transactional email. They go in the client's name and in their accounts. You estimate them with a range (low, expected, high) and set a spending limit with a warning. Never hide them inside your monthly fee: if consumption goes up, you eat the margin.
- New features: outside the monthly fee. They are quoted separately when they appear.

### Step 6. Build three options with different scopes

| Option | What it solves | For whom |
|---|---|---|
| Arranque (Starter) | The main pain, without complex integrations. The least that already shows. | Clients who hesitate or have a small budget. |
| Recomendada (Recommended) | The main pain plus what makes it sustainable (integration, exceptions, reports). | Most of them. It's the one you recommend with reasons from the diagnosis. |
| Completa (Full) | The above plus the source of value from the "favorable scenario", as a measurable pilot. | Clients with urgency and clear data. |

Each option carries: measurable result, scope, "not included", assumptions, installation, monthly fee, estimated third parties, timeline and how it is measured. The recommendation is written with a sentence from the client: "because you told me that what hurts most is…".

### Step 7. Milestones with objective acceptance and payment per milestone

A milestone is accepted when something can be seen and tested, not when it's "almost there". Format of each milestone:

- Artifact: what exists at the end (a bot answering on a test number, a dashboard with real data).
- Test: what someone from the client does, with what input, and what must happen (threshold: "answers in under 10 seconds in 20 of 20 test messages").
- Approver: the name of the client's person who says "yes".
- Payment: what percentage of the installation is charged on acceptance.

Typical split: 30% on approving the scope and delivering access, 40% on accepting the demo in the test environment, 30% on accepting in production. Silence is not acceptance: set a review deadline (5 business days) after which the milestone is considered accepted if there are no written comments.

---

## 3. Reference ranges with a date (snapshot of 2026-10-06)

Conversion used: the official exchange rate (TRM) of October 2, 2026, COP 3,307.73 per dollar (source: dolarhoy.co). Rounded to COP 3,300. The ranges are what others charge, not what you should charge: your price comes from the method in section 2 and is compared against this to see whether you're off the court.

### Installation by type of solution

| Solution | USD | Approximate COP | Source and date |
|---|---|---|---|
| WhatsApp bot with fixed replies | 300 to 800 (one-time payment) | 1.0 to 2.6 million | Consolidación Digital (Colombia), Apr 2026 |
| WhatsApp bot with conversational AI | 1,500 to 4,000 | 5 to 13 million | Consolidación Digital (Colombia), Apr 2026 |
| AI agent for WhatsApp Business | 2,000 to 3,500 | 6.6 to 11.5 million | Bithaus (Colombia), May 2026 |
| Autonomous agent with integrations (CRM, payments) | 5,000 to 15,000 or more | 16 to 50 million | Consolidación Digital (Colombia), Apr 2026 |
| Internal assistant over documents | 2,800 to 5,000 | 9 to 16.5 million | Bithaus (Colombia), May 2026 |
| Document automation with OCR | 3,500 to 8,000 | 11.5 to 26 million | Bithaus (Colombia), May 2026 |
| Suite of 3 to 5 administrative processes | 10,000 to 18,000 | 33 to 60 million | Bithaus (Colombia), May 2026 |
| WhatsApp chatbot with AI (Mexico) | 3,000 to 15,000 | 10 to 50 million | Duotach (Mexico), Apr 2026 |
| AI sales agent (Mexico) | 4,000 to 15,000 | 13 to 50 million | Duotach (Mexico), Apr 2026 |
| One AI use case in a small business (Peru) | 3,000 to 15,000 soles (about 800 to 4,000 USD) | 2.6 to 13 million | kom.pe (Peru), 2026 |
| Automation agency setup, small business (US) | 1,500 to 5,000 | 5 to 16.5 million | Taskip, Aug 2026 |
| AI chatbot setup (US) | 2,000 to 5,000 | 6.6 to 16.5 million | HummingAgent, 2026 |
| First AI agent (Spain) | 3,000 to 15,000 € | 11 to 55 million | Tenea, 2026 |

### Monthly fees

| Item | Range | Source and date |
|---|---|---|
| Managed AI agent on WhatsApp, Colombia | COP 390,000 to 1,350,000 per month; setup COP 420,000 to 1,400,000 | Ventiva.ia, updated Oct 5, 2026 |
| AI chatbot plans by conversations, Colombia | COP 399,000 to 1,590,000 per month; setup COP 500,000 to 2,500,000 | Botiffy, 2026 |
| AI platforms with CRM or ERP integration, Colombia | COP 700,000 to 1,500,000 per month | Botiffy, 2026 |
| Chatbot or agent maintenance, Mexico | USD 100 to 750 per month depending on type | Duotach, Apr 2026 |
| Technical consulting retainer, Mexico | MXN 14,000 to 40,000 per month (about USD 750 to 2,150) | Duotach, Apr 2026 |
| Agency retainer for a small business, US | USD 500 to 1,500 per month | Taskip, Aug 2026 |
| Monthly chatbot management, US | USD 500 to 1,500 per month | HummingAgent, 2026 |
| Automation maintenance, Spain | 300 to 2,000 € per month | IA sin código, 2026 |

### Third-party costs paid by the client

| Item | Range | Source and date |
|---|---|---|
| WhatsApp API (Meta), Colombia | marketing USD 0.0125 per template message (about COP 46); utility or authentication USD 0.0008 (about COP 3); replies within 24 hours at no cost | Colombian guides (Dinolabs, Botiffy), rates since Jul 2026. Confirm on Meta's official page |
| AI models for a small business WhatsApp bot | USD 20 to 80 per month | Bithaus, May 2026 |
| AI models with a thousand daily interactions | USD 250 to 400 per month | kom.pe, 2026 |
| Cloud server for a bot | USD 10 to 30 per month | Bithaus, May 2026 |

### Hourly rates (to calculate your floor)

| Profile | USD per hour | Source and date |
|---|---|---|
| Automation freelancer starting out (n8n, Make, Zapier) | 15 to 30 | Vacantes Remotas, 2026 |
| AI automation, entry level, Latin America | 30 to 50 | Vacantes Remotas, 2026 |
| AI automation, mid level (agents, integrations), Latin America | 50 to 90 | Vacantes Remotas, 2026 |
| AI integration developer on freelance platforms | 30 to 60; over 100 on enterprise projects | Quartz en español, 2026 |
| Per n8n or Make flow, one-time payment | 150 to 800 | Trabajo Freelance (Argentina), 2026 |

### Colombia data for the value calculation

| Datum | Value | Source and date |
|---|---|---|
| Monthly minimum wage 2026 | COP 1,750,905 | Decrees 1469 and 1470 of Dec 29, 2025 |
| Transport allowance 2026 | COP 249,095 | Same decrees |
| Additional cost for the employer | 48% to 58% on top of the agreed salary | Buk and Aleluya, 2026 guides |
| Real cost of an employee on the minimum wage | about COP 2.7 million per month | Aleluya, 2026 |
| Average receptionist salary | COP 1,735,545 per month | Magneto, 2026 |
| Monthly hours of a full-time employee | about 180 (42-hour week since Jul 2026, Law 2101 of 2021) | Not verified in this session |

---

## 4. Worked examples

### Example A. A restaurant that wants "a CRM" (a case run with `/discovery` and `/proposal`)

Fictional client: "Donde Chava", a single-location restaurant in Bogotá, lunches and deliveries. The owner writes: "I need a CRM because I don't know who my customers are".

Diagnosis (`/discovery`, one question at a time; what they ask for versus what they need):

- Asks for: a CRM.
- Needs (confirmed in the conversation): to stop losing WhatsApp orders when the two people at the register are busy, and to know who comes back so they can be brought back.
- Current process: two people answer WhatsApp and write orders in a notebook; each spends about 3 hours a day on it, 26 days a month. Confirmed.
- Volume: about 250 WhatsApp orders a week, average ticket COP 45,000, contribution margin 35%. Confirmed by the owner, no statement.
- Lost orders: "about 5%" for not answering in time. Estimated.
- Errors: about 3 wrongly taken orders a week, each costs about COP 30,000 between replacement and delivery. Estimated.
- Who decides: the owner. Urgency: December season. They already tried a fixed-menu bot and switched it off because customers got confused.
- Capability map (because the request brings several things): module 1, customer and order base; module 2, taking orders over WhatsApp with a human for exceptions (depends on module 1); module 3, repurchase campaigns (depends on 1 and on three months of data). Order: 1, 2, 3.
- Verdict: there is value. Decisions the client will make: how much to automate order taking, whether to move the WhatsApp number to the official API, who reviews the exceptions.

Step 1, measure:

- Time: 6 hours a day × 26 days = 156 hours a month. Cost per hour = 1,750,905 × 1.5 ÷ 180 = COP 14,590. Monthly cost = COP 2,276,000. 60% is recovered with module 2 (the human stays on exceptions). Gross monthly value: COP 1,366,000. Confidence: the hours figure is confirmed but the 60% is estimated, factor 0.6 → COP 820,000.
- Lost sales: 250 × 4.3 = 1,080 orders a month; 5% = 54 orders × 45,000 × 35% = COP 850,000. Estimated, factor 0.6 → COP 510,000.
- Errors: 13 a month × 30,000 = COP 390,000. Estimated, factor 0.6 → COP 234,000.
- Favorable scenario (not charged): repurchase through campaigns. It's measured in the Completa option as a pilot.

Step 2, year 1 value: adjusted monthly value COP 1,564,000. Effective months: 12 − 1 of implementation − 1 of adoption = 10. V = COP 15.6 million (about USD 4,700).

Step 3, floor. The seller already has their own CRM, so it's configuration, not construction: 16 hours of configuration and WhatsApp integration, 6 hours of testing and training. 22 hours × COP 100,000 (USD 30) × 1.2 = COP 2,640,000, plus COP 150,000 for a test number and server. Floor: COP 2.8 million.

Step 4, corridor: 10% to 20% of V = COP 1.56 to 3.12 million. The floor falls in the upper half. Installation of the Recomendada option: COP 3.0 million. Check: year 1 investment = 3.0 + 11 × 0.35 = COP 6.85 million; V ÷ investment = 2.3. That's low. It's said to the client like this: "in the first year it pays for itself more than twice; from the second year on, the system is almost free compared with what it recovers". If the owner confirms the sales statement and lost orders turn out to be 8%, V rises to about 20 million and the numbers improve. That's why the proposal asks for that datum before signing.

Steps 5 and 6, the three options:

| | Arranque | Recomendada | Completa |
|---|---|---|---|
| What it solves | Customer and order base (module 1), quick logging from WhatsApp Web, no bot | Modules 1 and 2: the bot takes orders and reservations and logs them; a person handles exceptions | Modules 1, 2 and 3: the above plus repurchase campaigns and a weekly report, as a 90-day pilot |
| Not included | Bot, Meta official API, campaigns | Campaigns, online payments, more than one location | Online payments, more than one location |
| Installation | COP 1.8 million | COP 3.0 million | COP 4.5 million |
| Monthly fee (CRM license plus maintenance) | COP 200,000 | COP 350,000 | COP 500,000 |
| Estimated third parties per month (in the client's name) | COP 0 | COP 60,000 to 150,000 (Meta and model) | COP 100,000 to 250,000 |
| Timeline | 1 week | 3 weeks | 5 weeks |
| How it's measured | orders logged per day | orders taken by the bot without intervention; response time; orders lost at 30 and 90 days | the above plus repurchase rate at 90 days |

Recommendation: the middle one, "because what hurts you most are the orders lost when the register is full, and only module 2 fixes that".

Step 7, milestones of the Recomendada: 30% (COP 900,000) on approving scope and delivering WhatsApp access; 40% (COP 1.2 million) when the bot takes 20 of 20 test orders and they land in the CRM, approved by the owner; 30% (COP 900,000) after one week in production with under 5% of orders escalated by mistake.

Adversarial review (fresh subagent, with only the diagnosis and the draft): it pointed out that the monthly fee didn't say who pays if Meta changes rates, that "not included: menu changes more than once a month" was missing and that the 60% hours recovery was optimistic for the first month. A third-party clause, the "not included" line and a note that the 60% is measured at 60 days were added. Version 2 of the draft.

### Example B. An accounting firm that wants "five AI agents"

Fictional client: a firm of four accountants, two partners and two assistants. The partner writes: "we want five AI agents".

Short diagnosis:

- Asks for: five agents.
- Needs (confirmed): not losing inquiries that come in over WhatsApp outside business hours and stop spending the assistants' time on repeated documents (certificates, collection letters, standard monthly reports).
- Volume: about 20 new inquiries a month outside business hours; the partner believes 30% are lost because they're answered the next day. They convert 1 in 4. Average first-year value of a new client COP 4 million, margin 50%. All estimated.
- Time: each assistant spends about 8 hours a week on repeated documents. Cost with payroll charges of an assistant: COP 60,000 per hour. Confirmed by the partner.
- Capability map: module 1, intake and classification of inquiries with a calendar; module 2, assisted drafting of recurring documents from templates and client data (depends on having clean templates); module 3, deadline alerts for each client (depends on a client base with dates that doesn't exist today). The other two "agents" they asked for have no pain behind them: they're noted as ideas, with no price.
- Security point: personal and financial data of third parties. Before signing, it goes through `/security-check` with Law 1581.

Year 1 value:

- Inquiries: 20 × 30% = 6 lost × 25% = 1.5 cases × 4 million × 50% = COP 3 million a month. Estimated, factor 0.6 → COP 1.8 million.
- Time: 16 hours a week × 4.3 = 69 hours × 60,000 = COP 4.1 million; 50% is recovered → COP 2.07 million. Estimated, factor 0.6 → COP 1.24 million.
- Adjusted monthly value: COP 3.04 million. Effective months: 9 (2 months of implementation). V = COP 27.4 million (about USD 8,300).

Corridor: COP 2.7 to 5.5 million. Floor for modules 1 and 2: 36 hours × 100,000 × 1.2 = COP 4.3 million. It fits, with a fair profit.

Options: Arranque (module 1) COP 3.2 million plus COP 400,000 a month; Recomendada (modules 1 and 2) COP 4.8 million plus COP 550,000 a month; Completa (1, 2 and 3) COP 7.5 million plus COP 800,000 a month, with module 3 as a separate phase that starts when the client base with dates exists. The five agents don't fit in the year 1 value and it's said in those words: "today the value is in two things; we'll look at the other three when these two have been running for three months".

---

## 5. When not to charge cheap (and what happens if you do)

- When the value is high and your floor is low. If you charge the floor, the client thinks "what is it leaving out on me?". The clients who pay least are the ones who question every decision the most and treat you as a vendor, not as an advisor (sources: MBO Partners, "3 reasons you're undercharging"; 6 Figure Creative, 2026).
- When the discount comes out of your margin. If you cut the price 20% and your costs stay the same, you can lose half your profit. Better to lower scope than price.
- When the client asks for a discount without giving anything in return. Trade: less scope, payment up front, a case study with their name, a referral. Never the same work for less.
- When you're starting out, you can charge less, but with a rule: an explicit launch price ("this is a first-clients price, it expires on day X"), in exchange for a testimonial and data for the case study. That way the low price is a decision, not insecurity.
- When you're afraid. Fear shows and the client reads it as doubt about the result. If the method gave you a figure, say it and close your mouth. The sale starts there.

---

## 6. Common mistakes

1. Charging by the hour. The client pays for your slowness and you punish your own efficiency.
2. Inflating the value to justify the price. It's discovered at 90 days and you lose the client and the referral.
3. A single option. The client decides yes or no, instead of how much.
4. Three identical options with different prices. It smells like a trick.
5. Hiding third-party costs in your monthly fee. The day Meta or the model raises prices, you pay.
6. Milestones without an objective test. "It's ready" and "I don't like it" turn into a fight.
7. An advance on signing without a milestone. Better 30% on approving the scope and delivering access: it's real work.
8. Selling new features inside maintenance. The monthly fee gets eaten in a week.
9. Quoting without a diagnosis. Every figure without a source is a guess with a letterhead.
10. Promising "savings" instead of "recovered capacity". If the restaurant doesn't lay anyone off, it doesn't save money; it recovers hours to sell more. Say it that way.
11. Copying this guide's ranges as if they were your price. They are the court, not the play.
12. Forgetting personal data. A bot that stores names and phone numbers has obligations (see [[ley-1581]]); quote the time to do it right.

---

## 7. How to say the price

- First the value in the client's words: "you told me you lose about 50 orders a month".
- Then the measurable result: "the system takes the orders even when the register is full, and at 30 days we measure how many were lost".
- Then the three options, in a table, from the smallest to the largest.
- Then the recommendation with its reason.
- Then the price of the recommended one, with installation and monthly fee separate. And silence.
- If they ask for a discount: "what do we take out?" or "what do I get in exchange?". Never "let me see what I can do".
- If they say it's expensive: "compared with what". Almost always they compare it with the free bot they switched off, not with the orders they lose.
- If there isn't enough value: "this isn't for you yet, and I'll tell you why". That sentence brings clients back after six months.

---

## 8. Sources consulted (2026-10-06)

Colombia and Latin America:

- Bithaus (Colombia), "Cuánto cuesta automatizar un proceso con IA en 2026", May 2, 2026: https://www.bithaus.co/blog/cuanto-cuesta-automatizar-con-ia-2026/
- Ventiva.ia (Colombia), "Cuánto cuesta un chatbot para WhatsApp en Colombia en 2026", updated Oct 5, 2026: https://ventivaia.com/cuanto-cuesta-chatbot-whatsapp-colombia/
- Consolidación Digital (Colombia), "Chatbot WhatsApp Colombia: precios reales 2026", Apr 5, 2026: https://www.consolidaciondigital.com/blog/inteligencia-artificial/cuanto-cuesta-chatbot-whatsapp-colombia
- Botiffy (Colombia), "Cuánto cuesta un chatbot de WhatsApp en Colombia (2026)": https://botiffy.com/blog-costo-chatbot-whatsapp-colombia.html
- Dinolabs (Colombia), "WhatsApp Business API en Colombia: precios": https://www.dinolabs.dev/blog/whatsapp-business-api-colombia-precios-como-obtenerla
- Duotach (Mexico), "Cuánto cuesta automatizar con IA en México 2026", Apr 12, 2026: https://duotach.com/blog/cuanto-cuesta-automatizar-ia-mexico
- kom.pe (Peru), "Cuánto cuesta implementar IA en una pyme peruana", 2026: https://kom.pe/cuanto-cuesta-implementar-ia-en-una-pyme-peruana/
- Vacantes Remotas, "Cuánto cobrar como freelancer en Latinoamérica en 2026": https://www.vacantesremotas.com/blog/cuanto-cobrar-como-freelancer-en-latinoamerica-en-2026
- Trabajo Freelance (Argentina), "Automatización de procesos con IA: freelancers y cuánto cuesta": https://www.trabajofreelance.com.ar/automatizacion-de-procesos-con-ia-freelancers-que-pueden-hacerlo-y-cuanto-cuesta/
- Quartz en español, "10 habilidades freelance en demanda y sus pagos en 2026": https://es.qz.com/habilidades-freelance-ms-demandadas-remuneracin
- 2026 minimum wage (Decrees 1469 and 1470 of 2025): https://consultorsalud.com/aumento-del-salario-minimo-en-colombia-2026/
- Real cost of an employee in Colombia 2026: https://www.buk.co/blog/costo-real-de-un-empleado-en-colombia-2026 and https://aleluya.com/blog/nomina/costo-de-un-empleado-en-colombia-2026/
- Receptionist salary in Colombia: https://www.magneto365.com/co/preguntas-frecuentes/recepcionista/cual-es-salario-de-un-recepcionista-en-colombia
- Exchange rate (TRM) of Oct 2, 2026: https://www.dolarhoy.co/2026-10-02

United States and Europe (for comparison):

- Taskip, "AI Automation Agency Pricing: $500–$20K+, 6 Models (2026)", updated Aug 18, 2026: https://taskip.net/ai-automation-agency-pricing/
- HummingAgent, "AI Automation Pricing 2026": https://hummingagent.ai/blog/ai-automation-cost-pricing-guide-2026
- Tenea (Spain), "Cuánto cuesta la IA agéntica. Precios 2026": https://blog.tenea.com/cuanto-cuesta-ia-agentica/
- IA sin código (Spain), "Agencia de automatización con IA: servicios, tarifas": https://iasincodigo.com/agencia-automatizacion-ia/

Value-based pricing method:

- Orb, "Value-based pricing formula explained": https://www.withorb.com/blog/value-based-pricing-formula
- Demand Curve, "Set a price, defend value": https://www.demandcurve.com/lessons/set-a-price-defend-value
- Summary of Alan Weiss's "Value-Based Fees": https://scottburleson.substack.com/p/book-summary-value-based-fees
- MBO Partners, "3 most common reasons you're undercharging": https://www.mbopartners.com/?p=26279

Related notes: [[diagnostico]], [[aprendizajes]], [[ley-1581]].

> Atajo · © 2026 David Bajonero · MIT
