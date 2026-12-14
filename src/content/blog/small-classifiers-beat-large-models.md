---
title: "When a Small Classifier Beats a Large Model"
description: "For routing, filtering and tagging, a small trained classifier is often faster, cheaper and more predictable than prompting a large language model."
pubDate: 2026-09-21
tags: ["AI"]
---

A large language model can classify almost anything if you describe the task in a prompt. That is also the problem. Every classification costs a model call, takes a second or more, and can change behaviour when the provider updates the model.

Many classification jobs need none of that. Routing a support ticket, filtering spam, or tagging content into a fixed set of categories are narrow tasks with labelled examples. A small classifier handles them well.

## When a classifier fits

- The labels are fixed and known in advance.
- You have a few hundred to a few thousand labelled examples, or you can create them.
- The call happens on every request, so latency and cost add up.
- You need the same answer for the same input, every time.

## When a language model is still the better choice

- The categories change often, or new ones appear faster than you can label.
- The input needs reasoning across several documents.
- You have no labelled data and need an answer while you collect some.

<figure>
<img src="/diagrams/classifier-decision.svg" alt="Decision tree for choosing between a language model and a small classifier" style="width:100%;border-radius:8px">
<figcaption>Decision guide. Three questions separate the jobs a small classifier should take from the ones that should stay with a language model.</figcaption>
</figure>

## A practical path

Start with the language model. Use it to label a sample of real inputs. Check those labels by hand on a subset. Then train a simple model, such as logistic regression on text embeddings or a small fine-tuned encoder, and measure it on a held-out set.

<figure>
<img src="/diagrams/classifier-loop.svg" alt="Loop from labelling with an LLM through training, measuring and deploying, then re-measuring on fresh data" style="width:100%;border-radius:8px">
<figcaption>Development loop. The large model labels and explores; the small model runs.</figcaption>
</figure>

Keep the language model as a fallback for low-confidence cases. Route only the uncertain inputs to it. This keeps most traffic on the cheap path and gives you a way to handle new cases.

<figure>
<img src="/diagrams/classifier-architecture.svg" alt="Cascade architecture: classifier first, language model for low-confidence inputs, fallback answers feed retraining" style="width:100%;border-radius:8px">
<figcaption>Cascade. Confident inputs stay on the cheap path; uncertain ones go to the model and become new training data.</figcaption>
</figure>

## Where it goes wrong

- **Training on the model's own mistakes.** If the labels came from a model, the classifier inherits its errors. Check a sample by hand.
- **No drift check.** Input distributions change. Re-measure on fresh data every few weeks.
- **Ignoring the threshold.** The confidence cutoff decides how much traffic falls back. Pick it from the cost of a wrong answer, not by default.

## Takeaway

Use a large model to explore a problem and a small model to run it. For fixed, high-volume decisions, the small model is usually the better engineering choice.
