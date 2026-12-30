---
title: "Idempotency Keys for Agent Tool Calls"
description: "An agent that retries a failed tool call can charge a card twice. A detailed design for idempotency at the tool layer: key derivation, an atomic storage protocol with leases and fencing, failure modes, testing and operations."
pubDate: 2026-03-14
tags: ["Software Engineering", "AI"]
related: "cleanroom"
---

When a network call times out, the caller does not know whether the server acted. The usual fix is to retry. That is safe for reads and dangerous for writes. A retried "send refund" can refund twice.

Agents make this worse. A model that loses a tool result often decides to call the tool again, and it has no notion that the first call may have succeeded. The retry logic lives in the model's reasoning, which you cannot unit test the way you test a function. It may retry immediately, retry with slightly different arguments, or retry three steps later after "forgetting" the first attempt.

This post describes a design that moves the protection out of the model and into the tool layer. It covers the requirements, the alternatives I would reject, the key and storage design, the concurrency protocol, failure modes, testing and day-to-day operations. A related place this shows up in my own work: the agent server in [CleanRoom](/projects/cleanroom/) asks for an idempotency key on writes.

## The core design in one page

| decision | rule | what it prevents |
|---|---|---|
| Enforce in trusted code | The tool layer owns keys and checks, never the model or the prompt | Duplicates caused by a model that lost context |
| Identity is the operation | By default the key covers run, step, tool and canonical arguments, not the attempt. A tool with a declared identity drops the step and keys on business fields | A new key on every retry |
| One atomic write decides ownership | A conditional insert with a lease is the only way to start work | Two workers executing the same step |
| Fence every completion | Results are written only by the current lease owner | A stalled worker overwriting the real result |
| The key travels downstream | The provider receives the same key | A crash between the effect and the bookkeeping |
| Unknown outcomes are reconciled | A timeout triggers a lookup, not a blind retry | Re-running an effect that already happened |

The last row is the idea this post adds to the standard pattern, described in "Ideas beyond the standard pattern" below.

## Scope

In scope: tool calls with side effects that an agent runtime can retry, such as payments, refunds, ticket creation, emails and record updates.

Out of scope: making the model itself deterministic, and rolling back effects across several tools. The second is a saga problem, covered briefly near the end.

## Requirements

- A side effect runs at most once per logical operation, even across retries, crashes and concurrent duplicates.
- The model cannot create a new key for the same operation by accident.
- A retry with the same key returns the original result, not an error, so the agent can continue.
- A retry with the same key but different arguments is rejected, because that is a bug in the caller.
- A worker that was slow, not dead, cannot overwrite the result of the worker that took over.
- Keys expire, so storage does not grow without bound.

<figure class="figure figure-scroll">
<img src="/diagrams/idempotency-architecture.svg" alt="Architecture: the agent calls a trusted tool layer that derives the key, checks the store and calls the provider with the key" style="width:100%;border-radius:8px">
<figcaption>Architecture. Key derivation and enforcement sit in trusted code, between the model and the provider.</figcaption>
</figure>

## Alternatives I would reject

| approach | why it falls short |
|---|---|
| Tell the model "do not call this twice" in the prompt | A request, not a guarantee. It fails exactly when the context is lost, which is when duplicates happen. |
| Let the model generate the idempotency key | The model will sometimes write a new key for the same operation. The protection disappears on the retries that matter. |
| Rely only on the provider's deduplication | Not every provider offers it, and the ones that do often expire keys quickly. It also does nothing for your own side effects, such as a database write. |
| Wrap the call in a database transaction | A transaction cannot roll back an HTTP call to an external provider. |
| Aim for exactly-once delivery | Not achievable across an unreliable network. The practical goal is at-least-once delivery with idempotent handling, which looks like exactly-once to the caller. |

## Which tools need protection

Not every tool needs a key. Classify each tool once, in its definition:

| class | examples | protection |
|---|---|---|
| Read-only | search, fetch a record | None. Retrying is free. |
| Idempotent write | "set status to closed", "put object at path" | Usually safe already. Still log the key for tracing. |
| Non-idempotent write | "send email", "charge card", "append row" | Full protocol below. |

Make the class a required field on the tool registration, so a new tool cannot ship without an explicit decision.

## Deriving the key

The key identifies the logical operation, not the attempt. Derive it from values the runtime controls:

```
key = hash(run_id, step_index, tool_name, canonical_args)
```

- `run_id` scopes the key to one agent execution.
- `step_index` distinguishes two identical calls made at different points in the same run. Refunding the same amount twice on purpose is two operations.
- `canonical_args` is the arguments serialized so that equal arguments always produce equal bytes.

Do not derive it from a timestamp, a random UUID, or a tool-call id emitted by the model. Each of those changes on retry, and a changed key means a second side effect.

### What this does not cover

The key above protects retries of the **same step**: the runtime re-sends a call, or a new worker resumes it. It does not protect the case where the model loses a result and decides to call the tool again. That is normally a new step, so `step_index` differs, the key differs and the effect runs twice.

For tools that declare a business identity ([idea 2](#2-a-declarative-tool-contract)) there is a second mode:

```
key = hash(tool_name, canonical(identity_fields), operation_id)
```

The same order and amount now map to the same key however many steps later the model asks, until the row expires. The price is that an intentional second identical refund is treated as a replay unless the caller supplies a new `operation_id`. That id has to come from trusted code or a user confirmation, never from the model. This trades a duplicate effect for a wrongly suppressed one, and which is worse depends on the tool. It is a design; I have not built or tested this mode.

### Canonicalization

Hashing `json.dumps(args)` is not enough, because key order and number formatting vary. A minimal canonical form:

```python
import hashlib, json

def canonical(args: dict) -> bytes:
    # sorted keys, no whitespace, no NaN, stable unicode handling
    return json.dumps(args, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False, allow_nan=False).encode("utf-8")

def derive_key(run_id: str, step: int, tool: str, args: dict) -> str:
    h = hashlib.sha256()
    for part in (run_id.encode(), str(step).encode(), tool.encode(), canonical(args)):
        h.update(len(part).to_bytes(4, "big"))   # length prefix avoids ambiguous joins
        h.update(part)
    return h.hexdigest()
```

Decide deliberately which arguments belong in the key. If the model adds an irrelevant field such as a free-text note on retry, including it creates a new key. Strip fields that do not change the effect, or define the key over a declared subset of arguments per tool.

## Storage

One table, keyed by the idempotency key:

| column | purpose |
|---|---|
| `key` | primary key |
| `args_hash` | detects same key with different arguments |
| `status` | `IN_PROGRESS`, `DONE`, `FAILED` |
| `owner_token` | identifies the worker holding the lease (the fencing token) |
| `lease_expires_at` | recovers from a crashed worker |
| `response` | stored result returned on replay |
| `created_at` | drives expiry |

```sql
CREATE TABLE idempotency (
  key              text PRIMARY KEY,
  args_hash        text        NOT NULL,
  status           text        NOT NULL CHECK (status IN ('IN_PROGRESS','DONE','FAILED')),
  owner_token      uuid        NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  response         jsonb,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idempotency_created_at ON idempotency (created_at);  -- for expiry sweeps
```

## State machine

<figure class="figure figure-scroll">
<img src="/diagrams/idempotency-states.svg" alt="State machine for an idempotency record with the behaviour of a duplicate call in each state" style="width:100%;border-radius:8px">
<figcaption>Record lifecycle. The status of the row decides what any later call with the same key does.</figcaption>
</figure>

- A row in `DONE` is replayed: return `response`.
- A row in `IN_PROGRESS` with an unexpired lease is a concurrent duplicate: return a retryable "in progress" error, not a second execution.
- A row in `IN_PROGRESS` with an expired lease belongs to a dead or stalled worker: the next caller takes the lease and runs the step.
- A row in `FAILED` means the side effect is known not to have happened, so the next call with the same arguments may run it again. Only a definite rejection may write this state; an unknown outcome stays `IN_PROGRESS`.

## The atomic acquire

The most important line in the design is the one that decides who owns the operation. Do it in a single statement so two workers cannot both win:

```sql
INSERT INTO idempotency (key, args_hash, status, owner_token, lease_expires_at)
VALUES ($1, $2, 'IN_PROGRESS', $3, now() + interval '30 seconds')
ON CONFLICT (key) DO UPDATE
   SET status = 'IN_PROGRESS',
       owner_token = EXCLUDED.owner_token,
       lease_expires_at = EXCLUDED.lease_expires_at
 WHERE (idempotency.status = 'FAILED'
        OR (idempotency.status = 'IN_PROGRESS' AND idempotency.lease_expires_at < now()))
   AND idempotency.args_hash = EXCLUDED.args_hash
RETURNING owner_token;
```

- If the statement returns a row, this worker owns the operation: it inserted a new row, took over an expired lease, or reopened a `FAILED` one.
- If it returns nothing, read the existing row and decide: `DONE` means replay, a live lease means `RetryLater`, and a different `args_hash` means a caller bug.

When the key hashes all the canonical arguments, the same key cannot arrive with a different `args_hash`. The conflict check matters only when the key covers a declared subset of them. Then hash the fields that change the effect and leave free text out, or a reworded note becomes a caller bug.

Any store with an atomic conditional write works. A key-value store with compare-and-set is enough. A read followed by a separate write is not.

## Fencing: the slow worker problem

Leases have a hole. A worker can stall (a long pause, a network partition) past its lease, then wake up and finish. Meanwhile a second worker took over and also finished. Both now try to record a result.

The `owner_token` closes this. Completion is a conditional update:

```sql
UPDATE idempotency
   SET status = 'DONE', response = $3
 WHERE key = $1 AND owner_token = $2 AND status = 'IN_PROGRESS';
```

If it updates zero rows, this worker lost ownership. It must not report its own result as authoritative. It should reload the row and return whatever the current owner recorded. For long calls, renew the lease on a timer while the call runs, and size the initial lease above the tool's own timeout.

## The request path

```python
def call_tool(run_id, step, tool, args):
    key = derive_key(run_id, step, tool, args)
    token = uuid4()
    row = store.acquire(key, args_hash(args), token, lease_seconds=30)  # one atomic statement
    if row.args_conflict:
        raise CallerBug("same key, different arguments")
    if row.status == DONE:
        return row.response
    if not row.owned:                      # live lease held by someone else
        raise RetryLater("operation in progress")
    try:
        result = tools[tool].execute(args, idempotency_key=key)  # pass the key downstream
    except OutcomeUnknown:                 # timeout or dropped connection: the effect may have happened
        store.release_lease(key, token)    # keep IN_PROGRESS, expire the lease so a retry can take over
        raise
    except DefiniteFailure as e:           # the provider rejected the call; nothing happened
        store.mark_failed(key, token, error=str(e))
        raise
    if not store.mark_done(key, token, result):    # fenced write; false = we lost ownership
        return store.read(key).response
    return result
```

Two details carry most of the weight.

- **Pass the key downstream.** If the external provider supports its own idempotency header, send the same key. Then a crash between the provider's action and `mark_done` is still safe.
- **Store the result only after the side effect has returned.** Otherwise a crash between the two leaves a row that claims completion for an effect that never happened.

<figure class="figure figure-scroll">
<img src="/diagrams/idempotency-crash-sequence.svg" alt="Sequence diagram of a crash after the provider charged and a retry that reuses the key" style="width:100%;border-radius:8px">
<figcaption>The hard case: a crash after the side effect. Passing the key downstream is what prevents the second charge.</figcaption>
</figure>

## A worked example

An agent issues `refund(order=812, amount=40.00)` as step 4 of run `r-77`.

1. The tool layer derives the key from `r-77`, `4`, `refund` and the canonical arguments, then acquires the row with a 30 second lease.
2. It calls the payment provider with the key as the provider's idempotency header. The provider refunds and replies, but the connection drops before the worker reads the reply.
3. The worker cannot tell whether the refund happened, so it releases its lease early and leaves the row `IN_PROGRESS`. The agent retries the step.
4. The new call derives the same key, takes over the released lease, and calls the provider again with the same key. The provider recognises the key and returns the original refund instead of creating a second one.
5. The worker records `DONE` with the provider's response and returns it. One refund exists.

Without the provider header, step 4 would have issued a second refund. The key stored in your own table only prevents the duplicate if the row was marked `DONE` before the retry. It cannot know about an effect whose reply was lost. That is why the key goes downstream.

## Failure modes

| failure | what happens | defence |
|---|---|---|
| Worker crashes after side effect, before `mark_done` | Lease expires, next caller re-runs the step | Pass the key downstream so the provider dedupes |
| Two workers call at once | One acquires, the other gets `RetryLater` | Atomic acquire |
| Stalled worker wakes after takeover | Two workers finish the same operation | Fencing token on completion; the loser discards its result |
| Model changes arguments on retry | Different `args_hash` under a new key | Keys include canonical args, so this is a new operation by design; log it and alert if it repeats |
| Same key, different arguments | `CallerBug` | Fail loudly; never execute |
| Lease shorter than the call | Second worker starts while first is still running | Renew the lease during long calls, size it above the tool's timeout |
| Retry arrives after the row expires | The operation runs again | Set the retention window longer than the longest realistic retry loop |
| Stored response contains sensitive data | Data sits in the table longer than needed | Store a reference or a redacted result, and apply the same retention rules as the source data |
| Store is unavailable | Cannot tell whether the call already happened | Fail closed for non-idempotent writes: return an error rather than risk a duplicate |

## Multi-step operations

A single tool call is the easy case. A workflow of several side effects (reserve stock, charge, send a confirmation) needs more than per-call keys:

- Give each step its own key, derived from the run and step index, so a replayed run skips completed steps.
- For effects that must be undone on failure, register a compensating action per step (cancel the reservation, refund the charge) and run them in reverse order. This is the saga pattern.
- Keep the compensation idempotent too. A refund that is retried must also be keyed.

## Testing

Test the protocol, not the model. A fake provider that counts calls makes the guarantees checkable:

```python
def test_concurrent_duplicates_run_once(store, provider):
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(lambda _: safe_call("r1", 4, "refund", ARGS), range(8)))
    assert provider.calls == 1
    assert sum(r.status == "ok" for r in results) >= 1   # others may see RetryLater

def test_crash_after_effect_does_not_double(store, provider):
    provider.crash_after_effect_once = True
    with pytest.raises(WorkerCrashed):
        call_tool("r1", 4, "refund", ARGS)
    expire_lease(store, key_for("r1", 4, "refund", ARGS))
    call_tool("r1", 4, "refund", ARGS)
    assert provider.effects == 1          # provider deduped on the key
```

Cases worth covering:

1. Sequential duplicates return the same response and run the effect once.
2. Concurrent duplicates execute exactly once.
3. A crash after the effect and before `mark_done` does not produce a second effect.
4. A stalled worker that wakes after takeover cannot overwrite the result.
5. Same key with different arguments is rejected.
6. Rows past the retention window are cleaned up and a later call is treated as new.

## Operating it

Track these, because they tell you whether the design is working:

- **Replay rate.** The share of calls answered from a stored `DONE` row. A sudden rise means something upstream started retrying more.
- **Takeover rate.** Leases taken over after expiry. A rise points to crashing or overloaded workers, or leases that are too short.
- **Args-conflict count.** Should be zero. Any non-zero value is a bug in a caller or in canonicalization.
- **Oldest `IN_PROGRESS` row.** A row stuck for much longer than the lease signals a defect in lease handling.
- **Table growth.** Confirms the expiry job is running.

Roll it out one tool at a time, starting with the highest-risk non-idempotent writes, and run the first release in observe-only mode that logs what it would have blocked.

## Ideas beyond the standard pattern

These go past "store a key and replay the result". Each one is a design proposal; I have not measured them in production.

### 1. Reconcile unknown outcomes instead of retrying blind

The dangerous moment is a timeout: the worker does not know whether the effect happened. The standard answer is to retry with the same key and hope the provider dedupes. That fails when the provider has no idempotency support, or when its key window has expired.

A **reconciler** closes the gap. It is a scheduled job that finds rows left `IN_PROGRESS` with a released lease, asks the provider whether the effect exists (most providers have a read-only lookup by reference, and your key can be the reference), and resolves the row to a fact.

<figure class="figure figure-scroll">
<img src="/diagrams/idempotency-reconciler.svg" alt="A reconciler resolves rows with unknown outcomes by looking up the effect at the provider" style="width:100%;border-radius:8px">
<figcaption>Reconciliation. Unknown becomes found, not found, or an alert. It is never a guess.</figcaption>
</figure>

```python
def reconcile(row):
    try:
        effect = provider.find_by_reference(row.key)      # read-only lookup
    except ProviderUnavailable:
        alert("reconcile-failed", row.key)                # stay IN_PROGRESS; never guess
        return
    if effect:
        store.mark_done_from_reconciler(row.key, effect.as_response())
    else:
        store.release_for_retry(row.key)                  # safe: no effect exists
```

The rule that makes this safe: a row is released for retry only when the provider confirms the effect does not exist. If the lookup itself fails, the row stays put and a person is told.

### 2. A declarative tool contract

Most of the protocol is the same for every tool: derive the key, acquire, fence, reconcile. Let the tool declare what is specific to it, and have the framework do the rest:

```python
@tool(
    effect="non_idempotent",
    identity=["order_id", "amount"],     # only these fields form the key
    retention="7d",
    reconcile=lookup_refund_by_reference,
)
def refund(order_id: str, amount: Decimal, note: str = "") -> Refund: ...
```

- `identity` fixes the canonicalization problem. The free-text `note` is not part of the operation, so a model rewording it on retry does not create a second refund.
- `effect` is required, so a new tool cannot ship without someone deciding how it behaves under retry.
- From the declaration the framework generates the key function, the acquire and fence calls, the reconciler wiring, and the duplicate and crash tests from the Testing section.

### 3. Key on plan nodes, not step positions

`step_index` breaks when the agent replans. Inserting one step shifts every later index, and a replayed run then produces different keys for effects that already happened. Use a stable **plan node id** assigned when the step is first planned, and keep it when the plan is edited. Positions are for display; ids are for identity. This helps with replanning, not with the lost-result re-call above, which the agent plans as a new node.

### 4. Tell the model when a result is a replay

A replayed result looks identical to a fresh one, so the model may narrate a second action ("I have now refunded the order again") or try to compensate for a duplicate that never happened. Wrap results in an envelope that says what really occurred:

```json
{ "result": { "refund_id": "rf_91" }, "replayed": true, "executed_at": "2026-03-14T10:02:11Z" }
```

The tool description tells the model that `replayed: true` means the effect had already happened and nothing new was done. That keeps the conversation consistent with reality.

### 5. Test with a retry amplifier

Instead of only writing duplicate-call tests, run the whole agent test suite under a fault-injecting wrapper that **sends every tool call twice** and **drops the first reply of every call**. The property to assert is simple: the final state of the world is identical to a fault-free run. Any divergence is a tool that is not safe to retry, found before a customer finds it.

## Trade-offs

- **Storage on the hot path.** Every protected call adds a write at the start and another at the end. For cheap reads, skip the protection.
- **Expiry versus late retries.** If a retry arrives after the row expires, it runs again. A longer window costs storage; a shorter one risks duplicates.
- **Responses can be stale.** A replayed `DONE` result reflects the moment of the original call. That is usually what the agent needs, but say so in the tool's contract.
- **Availability versus safety.** Failing closed when the store is down protects against duplicates and costs availability. For payments that is the right trade; for a low-risk notification it may not be.

## Takeaway

Retries are part of every distributed system, and agents retry more than most callers. Put the key in the tool layer, derive it from values the runtime owns, make acquisition atomic, fence completions with an owner token, and pass the key to the provider. Let the store, not the model, decide whether an operation has already happened.

## What was run

- **Run**, on SQLite 3.41.2 with synthetic data and an in-process fake provider: `canonical` and `derive_key`; the table definition, the acquire statement and the fenced completion statement; the `call_tool` request path; the two tests shown, which pass; and checks that a `FAILED` row can be acquired again, a live lease cannot, a different `args_hash` cannot, and a stale owner's completion updates no row.
- **Changed to run it:** `now()` and `interval` became SQLite date functions, and the numbered placeholders became SQLite's. I wrote the store methods, the fake provider and the test helpers, which the post does not show.
- **Not run:** PostgreSQL, so nothing here shows the statements behave the same there under real concurrent connections (the eight-thread test shares one SQLite connection behind a lock). The reconciler, the `@tool` contract, the business-identity mode, the plan node ids and the retry amplifier are designs and have not been run.
- **Numbers:** the 30 second lease and the refund amounts are examples, not measurements.
