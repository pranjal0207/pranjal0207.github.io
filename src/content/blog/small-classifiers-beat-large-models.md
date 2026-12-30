---
title: "When a Small Classifier Beats a Large Model"
description: "For routing, filtering and tagging, a small calibrated classifier with a language model fallback is faster, cheaper and more predictable than prompting a large model for everything. The architecture, the cost math, calibration, a precision-and-coverage contract, and how to run it."
pubDate: 2026-09-21
tags: ["AI"]
---

A large language model can classify almost anything if you describe the task in a prompt. That is also the problem. Every classification costs a model call, takes a second or more, and can change behaviour when the provider updates the model.

Many classification jobs need none of that. Routing a support ticket, filtering spam, or tagging content into a fixed set of categories are narrow tasks with labelled examples. A small classifier handles them well, and a language model can stay on duty for the cases the classifier is unsure about.

This post covers when to choose which, the architecture of a cascade, the cost math, how to calibrate confidence, a way to define the threshold as a contract instead of a guess, and how to operate the system once it is live.

## The core design in one page

<figure class="figure figure-scroll">
<img src="/diagrams/classifier-architecture.svg" alt="Cascade architecture: classifier first, language model for low-confidence inputs, fallback answers feed retraining" style="width:100%;border-radius:8px">
<figcaption>Cascade. Confident inputs stay on the cheap path; uncertain ones go to the model and become new training data.</figcaption>
</figure>

| decision | rule | what it buys |
|---|---|---|
| Cascade, cheap path first | A small model answers when it is confident; a language model handles the rest | Most traffic is fast, cheap and repeatable |
| Calibrated confidence | The score must mean what it says: 90% confidence is right about 90% of the time | The threshold becomes a real knob |
| Threshold from a contract | Choose a precision target, derive the threshold from it | The behaviour is a promise, not a magic number |
| Explicit unknown | Low confidence and out-of-scope inputs are routed, not forced into a label | New categories surface instead of hiding |
| Fallback feeds training | Fallback answers become candidate training examples; calibration uses a separate human-checked sample | Coverage grows with much less labelling work |

## When a classifier fits

- The labels are fixed and known in advance.
- You have a few hundred to a few thousand labelled examples, or you can create them.
- The call happens on every request, so latency and cost add up.
- You need the same answer for the same input, every time.

## When a language model is still the better choice

- The categories change often, or new ones appear faster than you can label.
- The input needs reasoning across several documents.
- You have no labelled data and need an answer while you collect some.

<figure class="figure figure-scroll">
<img src="/diagrams/classifier-decision.svg" alt="Decision tree for choosing between a language model and a small classifier" style="width:100%;border-radius:8px">
<figcaption>Decision guide. Three questions separate the jobs a small classifier should take from the ones that should stay with a language model.</figcaption>
</figure>

## The cost math

With a cascade, the expected cost and latency per request are:

```
expected_cost    = cost_small + f * cost_llm
expected_latency = latency_small + f * latency_llm
```

where `f` is the fallback fraction, the share of traffic below the confidence threshold. The classifier's own cost is close to zero compared with a model call.

An illustrative example. These are assumed figures to show the shape of the trade-off, not measurements:

| assumption | value |
|---|---|
| Language model call | 0.002 currency units, 800 ms |
| Small classifier | negligible cost, 15 ms |
| Fallback fraction `f` | 15% |

Language model for everything: 0.002 per request and 800 ms. Cascade: `0.15 * 0.002 = 0.0003` per request and `15 + 0.15 * 800 = 135 ms` on average, with the common case answered in 15 ms. The saving grows with volume, and the latency tail is better because 85% of requests never wait on a model.

The cascade only pays off if `f` is genuinely small and the classifier is accurate on the traffic it keeps. That is why the next sections matter.

## Building the training data

- **Bootstrap with the language model.** Have it label a sample of real inputs, then check a random subset by hand. If the model's labels are wrong, the classifier will learn the same mistakes.
- **Write labelling guidelines.** A short document with a definition and two examples per label removes most disagreements. Measure agreement between two labellers on a sample before trusting the labels.
- **Split by time, not at random.** Train on older data and evaluate on newer data. A random split lets near-duplicate inputs leak across the boundary and makes the model look better than it will be.
- **Watch the class balance.** Report per-class precision and recall, not only accuracy. A model that ignores a rare class can still score well overall.

## Choosing the model

| option | strengths | weaknesses | use when |
|---|---|---|---|
| TF-IDF plus logistic regression | Trains in seconds, easy to inspect | Misses meaning beyond keywords | A strong baseline; always build it first |
| Text embeddings plus logistic regression | Captures meaning, small and fast to train | Depends on the embedding model | Most routing and tagging jobs |
| Small fine-tuned encoder | Best accuracy on nuanced labels | More to train and serve | The embedding baseline plateaus |

Start with the first row. If it already meets the target, stop. Complexity has to earn its place.

## Calibration: making confidence mean something

A threshold only works if the score is trustworthy. Many classifiers are overconfident: a score of 0.95 might be right 85% of the time. Calibrate on held-out data:

```python
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression

base = LogisticRegression(max_iter=1000, class_weight="balanced")
model = CalibratedClassifierCV(base, method="sigmoid", cv=5)   # "isotonic" with more data
model.fit(X_train, y_train)
proba = model.predict_proba(X_val)
confidence = proba.max(axis=1)
```

Check it with a reliability table: group validation predictions by confidence bucket and compare the average confidence with the observed accuracy in each bucket. They should track each other. If they do not, recalibrate before choosing a threshold.

## The threshold as a contract

Idea: define the behaviour you want as a contract, then derive the threshold from it. Do not pick a number like 0.8 and hope.

> The classifier answers as many requests as it can while keeping precision on those answers at or above 97%. Everything else goes to the language model.

<figure class="figure figure-scroll">
<img src="/diagrams/classifier-coverage.svg" alt="Illustrative curve of precision against coverage with the threshold chosen where the curve meets the precision target" style="width:100%;border-radius:8px">
<figcaption>Precision and coverage. Raising coverage lowers precision. The contract fixes precision and lets the data tell you how much coverage you can have.</figcaption>
</figure>

Computing the threshold from validation data:

```python
import numpy as np

def pick_threshold(confidence, correct, target_precision=0.97):
    order = np.argsort(-confidence)                 # most confident first
    conf, ok = confidence[order], correct[order]
    precision_at_k = np.cumsum(ok) / np.arange(1, len(ok) + 1)
    good = np.where(precision_at_k >= target_precision)[0]
    if len(good) == 0:
        return None                                  # target unreachable: widen the fallback or improve the model
    k = good[-1]
    return conf[k], (k + 1) / len(conf)              # threshold, coverage
```

Picking the threshold and reporting its precision on the same examples is optimistic: the cut was chosen because it passed. Pick it on one split, confirm it on another that played no part, and report a lower confidence bound, not only the point estimate. The Wilson score bound is enough:

```python
from math import sqrt

def wilson_lower(correct, n, z=1.96):
    p = correct / n
    centre = p + z * z / (2 * n)
    spread = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (centre - spread) / (1 + z * z / n)
```

At 291 correct out of 300 answered (97%), the lower bound is about 94%, so 300 examples cannot show that the contract holds. Precision by rank is also not monotone: it can dip below the target and recover, and `good[-1]` then picks a cut beyond the dip, where the answers nearest the threshold are much worse than the average. Plot the curve before trusting the number.

Two benefits follow. A stakeholder can read the contract without knowing what a threshold is. And when you retrain, you re-derive the threshold from the same contract instead of re-tuning by feel.

## Handling the unknown

A classifier trained on five labels will force every input into one of them, including inputs that belong to none. Two measures help:

- **Add an explicit `other` class** and train on examples of out-of-scope inputs, so "none of these" is a valid answer.
- **Treat low confidence as a routing signal**, not an error. Inputs below the threshold go to the language model, which can recognise a genuinely new category.

Review the fallback stream regularly. A cluster of similar fallback inputs is often a new label you should add.

## Ideas beyond the standard pattern

Most cascades stop at "classifier first, model second". These additions make the system improve itself and stay honest.

### 1. Mine the disagreements

When the language model handles a fallback input, the small classifier still produces a prediction. Log both. Inputs where they **disagree** are the most informative examples you have: either the classifier is missing something or the model is wrong. Send those to human review first. This is active learning with the language model as a free second opinion, and it concentrates scarce labelling effort where it changes the model most.

### 2. Audit the confident path

The cascade never shows you the errors the classifier makes with high confidence, because those never reach the model. Fix that with a **shadow audit**: send a small random sample of confidently answered inputs to the language model anyway, and compare. The disagreement rate on this sample is an estimate of silent error on the path that carries most of your traffic. If it drifts above the contract, tighten the threshold or retrain.

### 3. Track coverage at fixed precision

Accuracy alone hides progress. The headline metric for a cascade is **coverage at the contracted precision**: how much traffic the classifier can answer while meeting the target. Fallback data should push this number up with each retrain. If coverage stays flat, the feedback loop is not working.

### 4. Make the threshold a deployment artefact

Store the threshold with the model version, derived from the contract at training time. A model and its threshold are one release. Changing either alone is how a "small tweak" quietly changes the fallback rate.

## Operating it

<figure class="figure figure-scroll">
<img src="/diagrams/classifier-loop.svg" alt="Loop from labelling with an LLM through training, measuring and deploying, then re-measuring on fresh data" style="width:100%;border-radius:8px">
<figcaption>Development loop. The large model labels and explores; the small model runs.</figcaption>
</figure>

**Roll out in stages.** Run the classifier in shadow mode first: it predicts on live traffic while the language model still answers, and you compare. Then let it answer a small share, and widen only while the contracted precision holds.

**Monitor four things:**

- **Fallback rate.** A rising rate means inputs are drifting away from the training data.
- **Confidence distribution.** A shift in the shape of the scores shows drift before accuracy visibly drops.
- **Per-class precision and recall** on a rolling labelled sample, not only overall accuracy.
- **Audit disagreement rate** from the shadow audit above.

**Retrain on a schedule**, using fallback answers and reviewed disagreements as new labels. These are not a fair sample: fallback inputs are the ones the classifier was unsure about, and the language model's label is not the truth. Train on them if they help, but calibrate and derive the threshold only from a random sample of traffic that a person has checked, held out from training. The shadow audit already collects half of this; have someone check its labels, on both sides of the threshold. After each retrain, re-run the calibration and re-derive the threshold from the contract on that sample before shipping.

## Where it goes wrong

| failure | effect | defence |
|---|---|---|
| Training on the model's own mistakes | The classifier inherits the model's errors | Hand-check a random sample of labels |
| Random train/test split | Leakage inflates measured accuracy | Split by time |
| Uncalibrated scores | The threshold does not mean what you think | Calibrate and check a reliability table |
| No drift check | Quality decays silently | Monitor fallback rate and score distribution; retrain on a schedule |
| Threshold set by default | Fallback rate and error rate are accidents | Derive it from a precision contract |
| Forcing unknown inputs into a label | New categories are hidden | Explicit `other` class and confidence routing |
| Never auditing the confident path | Silent errors go unseen | Shadow audit a small sample |

## Takeaway

Use a large model to explore a problem and a small model to run it. Put the small model first, calibrate its confidence, and define its threshold as a precision contract. Let the fallback path pay for itself by producing the labels that make the next version better, and audit the confident path so you know what the cheap answers cost you.

## What was run

- **Run**, on synthetic data with scikit-learn 1.5.1 and NumPy 1.26.4: the `CalibratedClassifierCV` snippet on a generated multi-class problem, `pick_threshold` (threshold picked on one split, precision checked on another) and `wilson_lower`, including the 291 of 300 figure.
- **Assumed, not measured:** the cost and latency table and everything computed from it, and the curve in the precision and coverage figure.
- **Not run:** no real labelled data, no language model, no cascade and no deployment. The ideas and operating advice are design, not results.
