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
<a href="/diagrams/classifier-fallback.html"><img src="/diagrams/classifier-fallback.png" alt="Diagram: classifier-fallback" style="width:100%;border-radius:8px"></a>
<figcaption>Interactive version: <a href="/diagrams/classifier-fallback.html"><u>open the diagram</u></a></figcaption>
</figure>

## A practical path

Start with the language model. Use it to label a sample of real inputs. Check those labels by hand on a subset. Then train a simple model, such as logistic regression on text embeddings or a small fine-tuned encoder, and measure it on a held-out set.

Keep the language model as a fallback for low-confidence cases. Route only the uncertain inputs to it. This keeps most traffic on the cheap path and gives you a way to handle new cases.

## Where it goes wrong

- **Training on the model's own mistakes.** If the labels came from a model, the classifier inherits its errors. Check a sample by hand.
- **No drift check.** Input distributions change. Re-measure on fresh data every few weeks.
- **Ignoring the threshold.** The confidence cutoff decides how much traffic falls back. Pick it from the cost of a wrong answer, not by default.

## Takeaway

Use a large model to explore a problem and a small model to run it. For fixed, high-volume decisions, the small model is usually the better engineering choice.
