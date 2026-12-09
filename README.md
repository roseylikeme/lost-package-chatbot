# Package Assistant: a lost-package chatbot

A customer-service chatbot that helps a shopper **track a package and, if it's lost, file a claim**, plus an **analyst dashboard** that shows where the bot is failing and what customers are actually asking. Built as a take-home prototype for eGain. Scenario chosen: *helping a customer track a lost package*.

![The chatbot next to the demo scenario panel](docs/screenshots/01-welcome.png)

## Approach

I set out to build two things, because a chatbot is a product that someone has to support after launch:

1. **A bot that handles the different situations a customer with a delivery question can be in.** "Where's my package?" is not one question. A package that is moving, one that was marked delivered but never arrived, and one that has stalled for a week need different help. So the bot looks the package up first and **branches on its status** instead of following one script:

   | Package status | What the customer really needs | What the bot does |
   |---|---|---|
   | In transit | Reassurance and an ETA | Status card, offer delivery alerts |
   | Out for delivery | Confirmation it's close | Status card, "arrives today" |
   | Label created | To know why nothing is moving | Explains the carrier hasn't collected it yet, offers alerts |
   | Delivered, customer says no | To rule out a mis-delivery | Search tips (porch, neighbors), then a claim |
   | Stalled for days | A remedy, not a status | Apologizes, offers a claim (replacement or refund) or waiting with alerts |

   When the customer types something unexpected, the bot never loops: it re-prompts with options, offers a person on the second miss, and hands off with context on the third (see [error handling](#error-handling-unexpected-input)).

2. **A dashboard for the people behind the bot,** so the next round of development is driven by evidence rather than guesses. Every customer message is logged (with personal data redacted), and the [analyst view](#the-support-side-analyst-view) turns the log into what a support analyst needs: how many chats the bot resolved alone, why chats reached a person, where customers get stuck, and a ranked list of the questions the bot couldn't answer. Each entry can become an engineering ticket with steps to reproduce.

The loop this enables is: **ship the bot, watch what customers ask that it can't handle, fix the highest-impact gap, and check that it improved.** The conversation design is half the job; supporting it in production is the other half.

## Run it

No dependencies and no build step. You need Node 18+ (tests only) and Python 3 (or any static file server).

```bash
npm start          # serves the app at http://localhost:8080
npm test           # runs the 58 unit, conversation and analytics tests
```

Then open <http://localhost:8080>. (ES modules require a web server, so double-clicking `index.html` won't work.)

**Try it fast:** the panel beside the chat has one-click sample packages for every branch, and a "Try breaking it" list for the error handling.

| Tracking number | Scenario | What to try |
|---|---|---|
| `EG100000001US` | In transit | Set up delivery alerts |
| `EG500000005US` | Out for delivery | Arrives today |
| `EG400000004US` | Label created | Not yet picked up |
| `EG200000002US` | Delivered, but customer says no | "No, I haven't" → search tips → claim (ZIP `78701`) |
| `EG300000003US` | Stalled 7 days | File a claim (ZIP `94103`) |

## The conversation

Full diagram and error-handling table: **[docs/flowchart.md](docs/flowchart.md)** (also [SVG](docs/flowchart.svg) / [PNG](docs/flowchart.png)).

![Conversation flowchart](docs/flowchart.png)

In one paragraph: the bot greets, asks for a tracking number, looks the package up and **branches on its status**. Moving packages get a status card and an offer of alerts. A package marked *delivered* triggers a "did you actually get it?" check, then neighbor/porch tips, then a claim. A stalled package goes straight to an apology and the claim option. A claim verifies the delivery ZIP, offers a replacement or refund, confirms, and returns a reference number. Every path ends with "anything else?" and a one-tap feedback question.

### Screenshots

| In transit → alerts | Error handling |
|---|---|
| ![](docs/screenshots/02-in-transit-alerts.png) | ![](docs/screenshots/03-error-handling.png) |
| **Lost package → claim** | **Claim filed** |
| ![](docs/screenshots/04-lost-package-claim.png) | ![](docs/screenshots/05-claim-filed.png) |
| **Frustration → offer a person** | **Automatic handoff with context** |
| ![](docs/screenshots/06-frustration-and-offer.png) | ![](docs/screenshots/07-handoff.png) |

## The support side: analyst view

A chatbot is only as good as the people who tune it. Every customer message the bot handles is logged as a **redacted event** (tracking numbers, emails, phone numbers and ZIP codes are replaced before anything is stored). Open <http://localhost:8080/analyst.html> (or the link under the demo panel) to see what a support analyst would:

- **Resolved by the bot** (containment) versus **handed to a person**, and *why* each handoff happened.
- **Where customers get stuck**: the share of messages at each step the bot couldn't use.
- A ranked **tuning backlog** of messages the bot missed, each tagged with a cause so it goes to the right owner: *Wording* (conversation design), *Format* (parser or format hint), or *Data* (looked valid, matched no record).
- **Draft ticket**: one click writes an engineering-ready bug report with steps to reproduce, expected versus actual, severity and a suggested fix.

Chat in one tab and watch the other update live, or press **Load sample data** to replay 20 scripted customers through the real engine.

![Analyst view with a drafted ticket](docs/screenshots/08-analyst-view.png)

## Error handling (unexpected input)

The brief asks for at least two examples; the bot has eight, all covered by tests.

1. **Malformed tracking number** (`EG12345`): explains the format with an example, asks again.
2. **Well-formed but unknown number** (`EG999999999US`): asks the customer to check their confirmation email.
3. **Invalid or wrong ZIP** during claim verification: says what was wrong and retries.
4. **Free text it can't use** (`blah`): re-prompts with tappable options, in different words each time.
5. **Empty or over-long message**: asks for a shorter one, with no penalty.
6. **Frustration** (`this is ridiculous`): empathizes and surfaces "Talk to a person".
7. **Escalation ladder**: on the 2nd consecutive miss it offers a human; on the 3rd it hands off automatically, passing along the package, claim and reason so the customer doesn't repeat themselves.
8. **Global commands** that work at every step: `agent`, `start over`, `help`.

## Design choices

- **Chips plus free text.** Every step offers one-tap suggested replies *and* accepts typed input. A typed reply is matched by the same rules as a tapped chip (a test checks every chip label), so both behave identically.
- **Branch on status, not on a script.** The bot reads the shipment and picks the right conversation. A delivered-but-missing package and a stalled package are different problems and get different help.
- **Never trap the customer.** A person is always reachable; repeated failure escalates instead of looping.
- **Warm, plain, one idea per message,** always ending with a clear next step.
- **eGain look and feel.** Colors, gradient, rounded white cards and pill buttons were sampled from egain.com: signature magenta `#B91D8F`, a purple-to-magenta gradient, near-black text, pale pink tints, and a Helvetica Neue / Open Sans type stack. This is an independent concept, not eGain's official UI; the logo isn't reproduced.
- **Accessible.** The transcript is an `aria-live` log, controls are labelled and keyboard-operable, magenta on white passes WCAG AA (5.8:1), and `prefers-reduced-motion` removes animation and typing pauses.

## How it's built

```
index.html, styles/app.css      Page and brand styling
src/
  main.js                       Wires engine to page
  bot/                          Conversation engine (no DOM, fully unit-tested)
    conversation.js             State machine + shared safety nets
    states.js                   The flow as a table: enter / quickReplies / onInput
    intents.js, parsers.js      Keyword intents; tracking-number and ZIP extraction
    copy.js                     Every word the bot says, in one place
    protocol.js                 State ids, message builders, handler results
    events.js                   Analytics events the engine emits, plus redaction
  services/                     Carrier data behind an async interface
    tracking-service.js         lookup(trackingNumber), swap for a real API
    mock-shipments.js           Sample packages (dates relative to "now")
  analytics/                    Event store, summary maths, ticket drafting, sample data
  ui/                           Rendering only: chat view, shipment card, demo panel, analyst view
analyst.html, src/analyst-main.js   The analyst page
tests/                          node:test: flows, errors, parsers, intents, service, analytics
```

Key decisions:

- **The engine never touches the DOM.** `send(text)` returns a plain `Turn` (messages, suggested replies, placeholder), so the whole conversation is testable in Node in milliseconds, and the same engine could sit behind a different channel such as SMS or an eGain widget.
- **The flow is data.** Adding or changing a step means editing one entry in `states.js`; the shared safety nets in `conversation.js` apply automatically.
- **The carrier API is an injected, async dependency,** so the mock can be replaced without changing the bot. Time and claim-ID generation are injected too, which keeps tests deterministic.
- **Observable by design.** The engine reports what it did through an optional `onEvent` callback; the logger is injected, can't break a chat if it fails, and sees only redacted text.
- **Plain JavaScript, ES modules, zero runtime dependencies.** JSDoc types document the shapes.

## Limitations (it's a prototype)

Intent matching is keyword-based rather than NLU; data is mocked; no live agent is connected; claims aren't persisted; analytics live in the browser's localStorage rather than a server. The slide deck covers what I'd do next.

## Presentation

[`docs/presentation.pdf`](docs/presentation.pdf), four slides: design choices, technical implementation, challenges, and improvements with more time.
