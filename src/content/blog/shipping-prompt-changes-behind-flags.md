---
title: "Shipping Prompt Changes Behind Feature Flags"
description: "A design for treating prompts as versioned, flagged, gated artifacts: a registry, a stable router, a rollout state machine, eval gates, and rollback that does not need a code deploy."
pubDate: 2026-06-02
tags: ["Software Engineering", "AI"]
---

A one-line prompt edit can change an application's behaviour as much as a large code change. Teams that would never deploy untested code often edit a prompt in production and hope for the best.

The fix is to give prompts the same delivery path as code: versioned, reviewed, gated by tests, rolled out in stages, and reversible without a redeploy. This post describes one design for that path.

## Requirements

- Every model call records the exact prompt version it used.
- A new version reaches a small share of traffic first, and the share can be raised or dropped at runtime.
- Traffic assignment is stable per user, so a user does not flip between versions mid-session.
- A version cannot widen its rollout unless it passes an eval gate.
- Rollback is a configuration change, not a code revert.

## Components

```
   ┌──────────────┐     ┌──────────────┐
   │ Prompt       │     │ Flag service │
   │ registry     │     │ (rollout %)  │
   └──────┬───────┘     └──────┬───────┘
          │ version record     │ percent, stage
          ▼                    ▼
   ┌────────────────────────────────┐      ┌───────────────┐
   │ Prompt client                  │─────►│ Model provider│
   │  route → render → call → log   │      └───────────────┘
   └──────────────┬─────────────────┘
                  │ prompt_version, latency, tokens, output id
                  ▼
           ┌──────────────┐     ┌──────────────┐
           │ Telemetry    │────►│ Eval gate    │
           └──────────────┘     └──────────────┘
```

- **Registry.** Prompts are immutable records. Editing creates a new version.
- **Flag service.** Holds the rollout percentage and stage for each prompt name.
- **Prompt client.** The only code that calls the model. It routes, renders, calls, and logs. Application code never builds prompts directly.
- **Eval gate.** Runs a fixed test set against a candidate version and returns pass or fail with scores.

## The version record

```python
@dataclass(frozen=True)
class PromptVersion:
    name: str            # "ticket-summary"
    version: int         # monotonically increasing
    template: str        # the text, with named placeholders
    model: str           # pinned model id, never "latest"
    params: dict         # temperature, max_tokens, and so on
    content_hash: str    # sha256 of template + model + params
    status: str          # DRAFT, CANARY, ROLLED_OUT, RETIRED
```

Pin the model in the record. A prompt tuned for one model is a different artifact on another, and silent upgrades break that link.

## Stable routing

Assign each user to a bucket with a hash, not a random draw:

```python
def bucket(user_id: str, prompt_name: str) -> int:
    digest = hashlib.sha256(f"{prompt_name}:{user_id}".encode()).digest()
    return int.from_bytes(digest[:4], "big") % 100   # 0..99

def choose_version(user_id, prompt_name, flag) -> int:
    if bucket(user_id, prompt_name) < flag.percent:
        return flag.candidate_version
    return flag.stable_version
```

Two properties matter here. The same user always gets the same bucket, so their experience is consistent. Including the prompt name in the hash means the same users are not always the canary for every prompt. Raising `percent` from 5 to 20 keeps the original 5% in the canary, so their data stays comparable across stages.

## The rollout state machine

```
DRAFT ──eval gate pass──► CANARY 5% ──metrics ok──► CANARY 25% ──metrics ok──► ROLLED_OUT
  │                          │                          │
  └── eval gate fail         └── guardrail breach ──────┴──► ROLLBACK (flag to stable)
```

- Advancing a stage requires two checks: the offline eval gate on the candidate, and live metrics for the current stage held for a minimum window.
- A guardrail breach drops the flag back to the stable version automatically. Do not wait for a human to read a dashboard.
- Only one candidate per prompt name is in flight at a time. Two candidates at once make attribution impossible.

## Gates and metrics

Choose metrics that match the task:

- **Offline gate:** a fixed set of representative inputs with expected properties (format valid, required fields present, no forbidden content, scored rubric above a floor). Check properties, not exact strings.
- **Live metrics:** user edits or rejections of the output, error rate, latency at p95, and tokens per call. A longer prompt raises cost on every request, so compare cost per call, not only quality.
- **Guardrails:** hard limits, such as schema-invalid output above a threshold, that trigger rollback without a judgement call.

Compare versions on the same time window. Traffic shape changes through the day, and comparing a canary at noon with stable at midnight tells you nothing.

## Rollback

Rollback is a flag write:

```python
flag.set(prompt="ticket-summary", candidate_version=None, percent=0)
```

For this to work, three things must hold:

1. The stable version is still deployable. Retiring a version is a separate, later step.
2. The prompt client reads the flag at call time or with a short cache, not once at process start.
3. Logs include `prompt_version`, so after a rollback you can find every affected output.

## Failure modes

| failure | effect | defence |
|---|---|---|
| Prompt edited in place | History lost; cannot reproduce old output | Immutable records, content hash |
| Model upgraded silently | Same prompt, different behaviour | Pin model in the record |
| Flag read once at startup | Rollback does not reach running processes | Read per call or short TTL cache |
| Gate checks only a few examples | Long-tail regressions pass | Include adversarial and edge inputs; keep the set growing |
| Two candidates in flight | Cannot attribute a metric change | One candidate per prompt name |
| Metrics compared across different windows | False improvements or regressions | Same window, same traffic mix |

## Testing the design

- Unit-test `bucket` for stability (the same inputs always map to the same bucket) and for uniformity over a large set of user ids.
- Test that raising the percentage only adds users to the canary, never removes them.
- Test the rollback path as a first-class case. A rollback that has never been exercised is not a rollback.

## Takeaway

A prompt is part of the program's behaviour. Give it an immutable version, a stable router, a gated rollout with automatic rollback, and logs that name the version. The flag is what makes a bad prompt a minor incident rather than a redeploy.

<figure>
<a href="/diagrams/prompt-flags.html"><img src="/diagrams/prompt-flags.png" alt="Diagram: prompt-flags" style="width:100%;border-radius:8px"></a>
<figcaption>Interactive version: <a href="/diagrams/prompt-flags.html"><u>open the diagram</u></a></figcaption>
</figure>
