---
title: "Shipping Prompt Changes Behind Feature Flags"
description: "A design for treating prompts as versioned, flagged, gated artifacts: a registry, a stable router, a rollout state machine, eval gates, and rollback that does not need a code deploy."
pubDate: 2026-06-02
tags: ["Software Engineering", "AI"]
related: "cleanroom"
---

A one-line prompt edit can change an application's behaviour as much as a large code change. Teams that would never deploy untested code often edit a prompt in production and hope for the best.

The fix is to give prompts the same delivery path as code: versioned, reviewed, gated by tests, rolled out in stages, and reversible without a redeploy. This post describes one design for that path.

## The core design in one page

| decision | rule | what it prevents |
|---|---|---|
| Version the whole behaviour | Prompt, model, parameters, tool schemas and parsers are one immutable bundle | Silent changes that bypass the rollout |
| One client calls the model | Application code never builds prompts or calls the provider directly | Unversioned, unlogged calls |
| Stable hash routing | A user's bucket never changes | Users flipping between versions, unreadable data |
| Shadow before canary | The candidate runs unseen, compared pair by pair | Showing users an untested version |
| Gated stages, automatic rollback | Each stage needs gate and metrics; breaches roll back by themselves | Waiting on a human to read a dashboard |
| Fail static | If the flag service is down, serve the last known good version | A control-plane outage becoming a quality incident |

The shadow stage and the behaviour bundle are the parts that go beyond the usual feature-flag recipe. They are described under "Ideas beyond the standard pattern".

## Requirements

- Every model call records the exact prompt version it used.
- A new version reaches a small share of traffic first, and the share can be raised or dropped at runtime.
- Traffic assignment is stable per user, so a user does not flip between versions mid-session.
- A version cannot widen its rollout unless it passes an eval gate.
- Rollback is a configuration change, not a code revert.

## Alternatives I would reject

| approach | why it falls short |
|---|---|
| Prompt as a string in code, changed through normal deploys | Safe but slow. Prompt iteration is tied to the release cycle and rollback means a redeploy. |
| Prompt stored in a database field and edited in place | Fast, but no history, no gate and no staged rollout. An edit reaches everyone at once. |
| A vendor prompt-management UI on its own | Good editing experience, but it does not know your metrics, your gate or your routing rules. |
| A generic A/B testing tool on its own | Splits traffic, but without immutable versions and pinned models you cannot reproduce what a user saw. |

## Components

<figure class="figure figure-scroll">
<img src="/diagrams/prompt-architecture.svg" alt="Architecture: registry and flag service feed a prompt client that calls the model and logs to telemetry, which feeds an eval gate" style="width:100%;border-radius:8px">
<figcaption>Architecture. One client is the only caller of the model; telemetry and the eval gate close the loop back to the flag.</figcaption>
</figure>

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

Pin the model in the record. A prompt tuned for one model is a different artifact on another, and silent upgrades break that link. Providers retire pinned model ids, so pinning also needs a re-pin plan: watch for the retirement notice and take the replacement model through the same gate as a new version.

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

<figure class="figure figure-scroll">
<img src="/diagrams/prompt-routing.svg" alt="Three rollout stages over hash buckets 0 to 99 showing the canary only grows" style="width:100%;border-radius:8px">
<figcaption>Stable routing. A user's bucket never changes, so raising the percentage only adds users to the canary.</figcaption>
</figure>

## The rollout state machine

<figure class="figure figure-scroll">
<img src="/diagrams/prompt-rollout.svg" alt="Rollout state machine from draft through canary stages to rolled out, with automatic rollback" style="width:100%;border-radius:8px">
<figcaption>Rollout stages. Advancing needs the eval gate and live metrics; a guardrail breach rolls back automatically.</figcaption>
</figure>

- Advancing a stage requires two checks: the offline eval gate on the candidate, and live metrics for the current stage held for a minimum window.
- A guardrail breach drops the flag back to the stable version automatically. Do not wait for a human to read a dashboard.
- Only one candidate per prompt name is in flight at a time. Two candidates at once make attribution impossible.

## Building the eval set

The offline gate is only as good as its test set. Build it from four sources:

1. **Hand-written canonical cases**, one or more per intended behaviour.
2. **Sampled real inputs**, anonymized, to match the true distribution.
3. **Edge and adversarial cases**: empty input, very long input, another language, an instruction hidden in the input.
4. **Regression cases from incidents.** Every bad output that reached a user becomes a permanent test.

Tag each case with a category so the gate reports **per slice**, not only overall. A change that improves the average while breaking one category should fail. Start with 50 to 200 cases and grow the set over time.

Score with deterministic checks first (schema valid, required fields present, length limits, forbidden strings). Use a model as a judge only for qualities you cannot check mechanically, and calibrate that judge against human labels on a sample. Keep a **frozen subset** you never tune against, so the gate cannot be overfitted. Where the check can be a program, I would not use a judge at all: [CleanRoom](/projects/cleanroom/), a patch verifier I built, decides without a model judge.

## Gates and metrics

Choose metrics that match the task:

- **Offline gate:** a fixed set of representative inputs with expected properties (format valid, required fields present, no forbidden content, scored rubric above a floor). Check properties, not exact strings.
- **Live metrics:** user edits or rejections of the output, error rate, latency at p95, and tokens per call. A longer prompt raises cost on every request, so compare cost per call, not only quality.
- **Guardrails:** hard limits, such as schema-invalid output above a threshold, that trigger rollback without a judgement call.

Compare versions on the same time window. Traffic shape changes through the day, and comparing a canary at noon with stable at midnight tells you nothing.

## Comparing versions with statistics

Live comparisons need enough traffic to separate a real change from noise. For a rate such as "output rejected by the user", a rough sample size per arm to detect a change of `delta` from a baseline rate `p` is:

```
n ≈ 16 * p * (1 - p) / delta^2
```

As an illustration with assumed numbers: a 10% baseline rejection rate and a target of detecting a 2 percentage point change gives `16 * 0.1 * 0.9 / 0.02^2 = 3,600` requests per arm. Small canaries therefore need to run long enough to collect that, or they will only catch large regressions.

Decide the window **before** looking at results. Checking repeatedly and stopping when the numbers look good inflates false positives. A simple two-proportion test for the live stage:

```python
from math import sqrt

def z_two_proportions(x1, n1, x2, n2):
    p1, p2, p = x1 / n1, x2 / n2, (x1 + x2) / (n1 + n2)
    se = sqrt(p * (1 - p) * (1 / n1 + 1 / n2))
    return (p1 - p2) / se        # |z| > 1.96 is roughly 95% confidence
```

Both the formula and this test assume that requests are independent. Routing is per user, so one user's requests are correlated, and the calculation understates the variance: the real sample needed is larger and a "significant" z is weaker than it looks. Analyse one number per user, or use cluster-robust standard errors.

The rollout plan itself belongs in configuration, reviewed like code:

```yaml
prompt: ticket-summary
candidate: 14
stages:
  - { name: shadow,    percent: 0,   shadow: true, min_samples: 500 }
  - { name: canary-5,  percent: 5,   min_hours: 24 }
  - { name: canary-25, percent: 25,  min_hours: 24 }
  - { name: full,      percent: 100 }
guardrails:
  schema_invalid_rate: { max: 0.01 }
  p95_latency_ms:      { max_ratio_vs_stable: 1.2 }
  tokens_per_call:     { max_ratio_vs_stable: 1.3 }
```

## Rollback

Rollback is a flag write:

```python
flag.set(prompt="ticket-summary", candidate_version=None, percent=0)
```

For this to work, three things must hold:

1. The stable version is still deployable. Retiring a version is a separate, later step.
2. The prompt client reads the flag at call time or with a short cache, not once at process start.
3. Logs include `prompt_version`, so after a rollback you can find every affected output.

## Ideas beyond the standard pattern

### 1. Version the behaviour bundle, not just the prompt

A prompt is only one input to what the application does. A tool description, an output parser, a retrieval setting or a temperature change can alter behaviour as much as a prompt edit. Hash them together:

```python
bundle_hash = sha256(prompt_template, model_id, params, tool_schemas, output_parser_version, retrieval_config)
```

The rollout moves one atomic unit. Logs record the bundle hash, so "which behaviour produced this output" always has an exact answer, and a parser change goes through the same gate as a prompt change.

### 2. Add a shadow stage with paired comparison

Before any user sees the candidate, run it **in shadow**: for each live request, the stable version answers the user while the candidate also runs on the same input, and its output is discarded after scoring.

<figure class="figure figure-scroll">
<img src="/diagrams/prompt-shadow.svg" alt="The stable version is served while the candidate runs in shadow and both outputs are compared per input" style="width:100%;border-radius:8px">
<figcaption>Shadow stage. The same input goes to both versions, and the comparison is paired.</figcaption>
</figure>

Paired data is much stronger than comparing two separate traffic groups. Both versions saw the same inputs, so input difficulty cancels out. Analyse the per-input score differences:

```python
import random

def paired_diff_ci(stable_scores, candidate_scores, n_boot=2000, alpha=0.05):
    diffs = [c - s for s, c in zip(stable_scores, candidate_scores)]
    means = []
    for _ in range(n_boot):
        sample = random.choices(diffs, k=len(diffs))      # bootstrap resample
        means.append(sum(sample) / len(sample))
    means.sort()
    lo, hi = means[int(alpha / 2 * n_boot)], means[int((1 - alpha / 2) * n_boot) - 1]
    return sum(diffs) / len(diffs), (lo, hi)
```

If the interval for the mean difference sits clearly below zero, stop before any user is affected. The costs are extra model calls (shadowing all traffic roughly doubles model spend, so sample if that matters) and the need for an automatic scorer, which is why the offline eval set matters. The benefit is a regression caught with zero user exposure.

### 3. Turn production corrections into eval cases

When users edit or reject an output, capture the input, the output and the correction in a review queue. A person approves the useful ones, and they join the eval set tagged as regressions. The gate then grows from real failures instead of imagined ones, and the same mistake cannot ship twice.

### 4. Keep a regression budget

Rather than "no regressions ever", which blocks all progress, give each release a small written budget: how much quality loss in a low-priority slice is acceptable in exchange for a gain elsewhere. Spending the budget is an explicit, reviewed decision, and exceeding it fails the gate.

### 5. Fail static

The flag service is part of the control plane, and it will be unavailable sometimes. The prompt client should cache the last known good configuration in memory and on local disk. If it cannot reach the service, it serves the **stable** version from that cache and raises an alert. It must never default to the candidate. An outage of the control plane then costs you the ability to change rollouts, not the quality of answers.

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

## Operating it

**Logging and privacy.** Log the bundle hash, version, latency, token counts and an output id with every call. Keep raw inputs and outputs only where you need them, with redaction and a retention limit. Version ids and hashes are usually enough to investigate a problem.

**A short runbook:**

| symptom | check | action |
|---|---|---|
| Complaints or rejections rise | Group by bundle hash; is the candidate overrepresented? | Set the candidate percent to 0 |
| Latency or cost up | Compare tokens per call between versions | Roll back; trim the prompt before retrying |
| Flag service unreachable | Clients should serve the cached stable version | Confirm the alert fired; fix the service |
| Gate passes but users disagree | Is the failing case in the eval set? | Add it as a regression case, then fix |

## Takeaway

A prompt is part of the program's behaviour. Give it an immutable version, a stable router, a gated rollout with automatic rollback, and logs that name the version. The flag is what makes a bad prompt a minor incident rather than a redeploy.

## What was run

- **Run**, on synthetic data: `bucket` (the same input gives the same bucket, the 100 buckets are close to uniform over 100,000 made-up user ids, and raising the percentage only adds users), `z_two_proportions` and `paired_diff_ci` on generated counts and scores.
- **Computed, not measured:** the 3,600 requests per arm follows from the assumed 10% baseline and 2 point change.
- **Not run:** there is no registry, flag service, prompt client, shadow stage or rollout here. The `PromptVersion` record, the YAML plan, the `flag.set` call and the bundle hash are illustrations.
