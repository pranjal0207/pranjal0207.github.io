---
title: "Idempotency Keys for Agent Tool Calls"
description: "An agent that retries a failed tool call can charge a card twice. A design for idempotency keys at the tool layer: key derivation, a storage state machine, concurrency, and failure modes."
pubDate: 2026-03-14
tags: ["Software Engineering", "AI"]
---

When a network call times out, the caller does not know whether the server acted. The usual fix is to retry. That is safe for reads and dangerous for writes. A retried "send refund" can refund twice.

Agents make this worse. A model that loses a tool result often decides to call the tool again, and it has no notion that the first call may have succeeded. The retry logic lives in the model's reasoning, which you cannot test the way you test a function.

This post describes a design that moves the protection out of the model and into the tool layer.

## Requirements

- A side effect runs at most once per logical operation, even across retries, crashes and concurrent duplicates.
- The model cannot create a new key for the same operation by accident.
- A retry with the same key returns the original result, not an error, so the agent can continue.
- A retry with the same key but different arguments is rejected, because that is a bug in the caller.
- Keys expire, so storage does not grow without bound.

<figure>
<img src="/diagrams/idempotency-architecture.svg" alt="Architecture: the agent calls a trusted tool layer that derives the key, checks the store and calls the provider with the key" style="width:100%;border-radius:8px">
<figcaption>Architecture. Key derivation and enforcement sit in trusted code, between the model and the provider.</figcaption>
</figure>

## Deriving the key

The key identifies the logical operation, not the attempt. Derive it from values the runtime controls:

```
key = hash(run_id, step_index, tool_name, canonical_args)
```

- `run_id` scopes the key to one agent execution.
- `step_index` distinguishes two identical calls made at different points in the same run.
- `canonical_args` is the arguments serialized with sorted keys and fixed number formats, so equal arguments always hash equal.

Do not derive it from a timestamp, a random UUID, or a tool-call id emitted by the model. Each of those changes on retry, and a changed key means a second side effect.

## Storage

One table, keyed by the idempotency key:

| column | purpose |
|---|---|
| `key` | primary key |
| `args_hash` | detects same key with different arguments |
| `status` | `IN_PROGRESS`, `DONE`, `FAILED` |
| `lease_expires_at` | recovers from a crashed worker |
| `response` | stored result returned on replay |
| `created_at` | drives expiry |

## State machine

<figure>
<img src="/diagrams/idempotency-states.svg" alt="State machine for an idempotency record with the behaviour of a duplicate call in each state" style="width:100%;border-radius:8px">
<figcaption>Record lifecycle. The status of the row decides what any later call with the same key does.</figcaption>
</figure>

- A row in `DONE` is replayed: return `response`.
- A row in `IN_PROGRESS` with an unexpired lease is a concurrent duplicate: return a retryable "in progress" error, not a second execution.
- A row in `IN_PROGRESS` with an expired lease belongs to a dead worker: the next caller takes the lease and runs the step.
- A row in `FAILED` may be retried only if the side effect is known not to have happened. Otherwise surface the failure.

## The request path

```python
def call_tool(run_id, step, tool, args):
    key = derive_key(run_id, step, tool, args)
    row = store.acquire(key, args_hash(args), lease_seconds=30)  # atomic insert-or-read
    if row.conflict_args:
        raise CallerBug("same key, different arguments")
    if row.status == DONE:
        return row.response
    if row.status == IN_PROGRESS and not row.lease_expired:
        raise RetryLater("operation in progress")
    try:
        result = tools[tool].execute(args, idempotency_key=key)  # pass the key downstream
    except RetryableError:
        store.mark_failed(key, retryable=True)
        raise
    store.mark_done(key, result)  # only after the side effect has returned
    return result
```

Two details carry most of the weight.

- **Pass the key downstream.** If the external provider supports its own idempotency header, send the same key. Then a crash between the provider's action and `mark_done` is still safe.
- **`acquire` must be atomic.** Use an insert with a unique constraint, or a conditional update. A read followed by a write is a race between two workers.

<figure>
<img src="/diagrams/idempotency-crash-sequence.svg" alt="Sequence diagram of a crash after the provider charged and a retry that reuses the key" style="width:100%;border-radius:8px">
<figcaption>The hard case: a crash after the side effect. Passing the key downstream is what prevents the second charge.</figcaption>
</figure>

## Failure modes

| failure | what happens | defence |
|---|---|---|
| Worker crashes after side effect, before `mark_done` | Lease expires, next caller re-runs the step | Pass the key downstream so the provider dedupes |
| Two workers call at once | One acquires, the other gets `RetryLater` | Atomic acquire |
| Model changes arguments on retry | Different `args_hash` under a new key | Keys include canonical args, so this is a new operation by design; log it |
| Same key, different arguments | `CallerBug` | Fail loudly; never execute |
| Lease shorter than the call | Second worker starts while first is still running | Renew the lease during long calls, or size it above the tool's timeout |
| Row never cleaned up | Table grows | Expire rows after the retry window |

## Testing

Test the state machine, not the model. Three cases cover most of the risk:

1. Call twice sequentially with the same key; the side effect runs once and both calls return the same response.
2. Start two calls concurrently with the same key; exactly one executes.
3. Simulate a crash after the side effect and before `mark_done`; the recovered call must not produce a second effect when the downstream dedupes on the key.

## Trade-offs

- **Storage on the hot path.** Every tool call writes twice. For cheap reads, skip the protection and mark them idempotent by definition.
- **Expiry versus late retries.** If a retry arrives after the row expires, it runs again. Set the window longer than your longest realistic retry loop.
- **Responses can be stale.** A replayed `DONE` result reflects the moment of the original call. That is usually what the agent needs, but say so in the tool's contract.

## Takeaway

Retries are part of every distributed system, and agents retry more than most callers. Put the key in the tool layer, derive it from values the runtime owns, make acquisition atomic, and let the store, not the model, decide whether an operation has already happened.

