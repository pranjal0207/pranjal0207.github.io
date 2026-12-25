import { defineCollection, z } from 'astro:content';

const blog = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    related: z.string().optional(), // slug of a case study
  }),
});

// Case studies. `thesis` is the one design idea the page argues; `status` is
// the honest state of the code, not of the ambition.
const projects = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    thesis: z.string(),
    finding: z.string(),
    description: z.string(),
    status: z.enum(['built', 'prototype']),
    order: z.number(),
    stack: z.array(z.string()),
    repo: z.string().url().optional(),
    thumb: z.string().optional(),
    plain: z.string().optional(), // one plain-English sentence
    inShort: z.object({ what: z.string(), did: z.string(), unproven: z.string() }).optional(),
    origin: z.string().optional(), // where the code came from
  }),
});

// Study notes: general system design reference written in my own words. Not
// project claims, so there is no status or evidence block.
const notes = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    order: z.number(),
    group: z.enum(['Framework', 'Core concepts', 'Patterns', 'Technology']),
    updated: z.coerce.date(),
    sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
  }),
});

export const collections = { blog, projects, notes };
