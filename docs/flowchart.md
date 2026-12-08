# Conversation flow

The whole conversation as a decision tree. It mirrors the state table in [`src/bot/states.js`](../src/bot/states.js) one-to-one.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Helvetica Neue, Open Sans, Arial, sans-serif", "primaryColor": "#FEF0FD", "primaryBorderColor": "#B91D8F", "primaryTextColor": "#212121", "lineColor": "#7B2D9B", "tertiaryColor": "#ffffff"}, "flowchart": {"curve": "basis", "htmlLabels": false, "useMaxWidth": false, "nodeSpacing": 28, "rankSpacing": 34}}}%%
flowchart TD
  start([Greeting + 3 choices]) --> intent{What do you need?}
  intent -->|Track / lost| ask[Ask for tracking number]
  ask --> valid{Valid format?}
  valid -->|No| fmt[Explain format with example]
  fmt --> ask
  valid -->|Yes| lookup{Look up shipment}
  lookup -->|Not found| nf[Ask to double-check]
  nf --> ask

  lookup -->|Label created, in transit,<br/>out for delivery| card[Status card + ETA]
  card --> alerts[Offer text or email alerts]

  lookup -->|Delivered| recv{Did you receive it?}
  recv -->|Yes| more
  recv -->|No| tips[Search tips:<br/>porch, neighbors, mailbox]
  tips -->|Found it| more
  tips -->|Still missing| zip

  lookup -->|Delayed or stalled| delayed[Apologize, offer options]
  delayed -->|File claim| zip[Verify delivery ZIP]
  delayed -->|Keep waiting| alerts
  zip -->|Wrong or invalid| zip
  zip -->|Verified| fix[Replacement or refund?]
  fix --> confirm{Confirm claim?}
  confirm -->|Change| fix
  confirm -->|Yes| filed[Claim filed + reference number]

  alerts --> more
  filed --> more[Anything else?]
  more -->|Track another| ask
  more -->|That's all| fb[Feedback]
  fb --> done([End])

  anytime[/"From any step:<br/>'agent' · 3 unusable replies · frustration"/] -.-> agent[[Hand off to a person<br/>with package + claim context]]
  restart[/"From any step: 'start over'"/] -.-> start

  classDef handoff fill:#7B2D9B,stroke:#7B2D9B,color:#fff;
  classDef terminal fill:#B91D8F,stroke:#B91D8F,color:#fff;
  classDef error fill:#FFF4E5,stroke:#E08A1E;
  class agent handoff;
  class start,done terminal;
  class fmt,nf error;
```

## Reading the diagram

| Shape | Meaning |
|---|---|
| Diamond | The bot branches on package status or the customer's answer |
| Amber box | An error-handling step (bad input, not found) |
| Purple box | Escalation to a person |
| Dotted arrows | Safety nets available at every step |

## Error handling, summarized

| Situation | What the bot does |
|---|---|
| Malformed tracking number (`EG12345`) | Explains the format with an example and asks again |
| Valid format but unknown (`EG999999999US`) | Asks the customer to check their confirmation email |
| Wrong or malformed ZIP during claim verification | Says what was wrong and retries |
| Free text it can't use | Re-prompts with suggested replies; strike counter increases |
| Empty or over-long message | Asks for a shorter message, no penalty |
| Frustration (`this is ridiculous`) | Empathizes and shows a "Talk to a person" shortcut |
| Second unusable reply in a row | Offers to connect a person |
| Third unusable reply in a row | Hands off automatically with context |
