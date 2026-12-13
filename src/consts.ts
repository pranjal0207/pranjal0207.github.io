type Config = {
  title: string;
  description: string;
  lang: string;
  profile: {
    author: string;
    description?: string;
  }
}

type SocialLink = {
  icon: string;
  friendlyName: string;
  link: string;
}

type WorkExperience = {
  id: number;
  position: string; 
  company: string;
  start: Date;
  end: Date;
  points: Array<string>;
  compnay_link: string;
  technologies: string;
  isPresent: boolean
}

type Skill = {
  title: string;
  desc: string;
}

type Project = { 
  id:number;
  title: string;
  keywords: string;
  github:string|null;
  manuscript:string|null;
  points:Array<string>;
}

export const siteConfig: Config = {
  title: "Pranjal Rane",
  description: "Experienced Full Stack Software Engineer, with profound expertise in advanced cloud technologies specializing in scalable, production-grade software solutions with AI integration. Skilled in optimizing system efficiency and user engagement within both corporate and startup environments.",
  lang: "en-GB",
  profile: {
    author: "Pranjal Rane",
    description: "Experienced Full Stack Software Engineer, with profound expertise in advanced cloud technologies specializing in scalable, production-grade software solutions with AI integration. Skilled in optimizing system efficiency and user engagement within both corporate and startup environments."
  }
}

export const socialLinks: Array<SocialLink> = [
  {
    icon: "mdi:github",
    friendlyName: "Github",
    link: "https://github.com/pranjal0207",
  },
  {
    icon: "mdi:linkedin",
    friendlyName: "LinkedIn",
    link: "https://www.linkedin.com/in/pranjal-rane/",
  },
  {
    icon: "mdi:email",
    friendlyName: "email",
    link: "mailto:pranjal.rane0207@gmail.com",
  }
];

export const NAV_LINKS: Array<{ title: string, path: string }> = [
  {
    title: "Home",
    path: "/",
  },
  {
    title: "About",
    path: "/about",
  },
  {
    title: "Work_Experience",
    path: "/work",
  },
  {
    title: "Projects",
    path: '/projects'
  },
  {
    title: "Blog",
    path: "/blog",
  },
  {
    title: "Resume",
    path: "https://drive.google.com/file/d/1Q4bpu82wdt7298aG6yDE3tvIDxEUjpHF/view?usp=sharing"
  }
];

export const WORK_EXPERIENCE: Array<WorkExperience> = [
	  {
      id: 1,
      position: "Software Engineer II",
      company: "Apple",
      start: new Date("2024-11-01"),
      end: new Date("2026-12-13"),
      points: [
        "Co-architected a B2B platform to retire legacy middleware by making partner onboarding a JSON configuration change, cutting onboarding from about a month to 1.5 days per integration (about 95%) as 20 integrations for 10 partners went live in 30 days",
        "Built the platform's asynchronous Kafka workflows and shipped them to production, passing only ids over Kafka and persisting payloads for restart recovery, tracking transaction state and errors in Oracle, and exposing per-step retry and skip policies in JSON",
        "Offloaded an estimated 87% to 97% of backend calls per transaction, keeping backend load flat as traffic grew, by architecting and owning a per-pod cache with Kafka broadcast invalidation, TTL fallback and OAuth token caching, chosen over MongoDB",
        "Halved transaction intake time before async processing, as measured by p95 from over 30 s to under 15 s and the average from 6.8 to about 3 s (QA-validated), by removing a duplicate upload and blocking audit writes, so partners saw fewer failed requests and retries",
        "Reviewed a new AS2 partner-messaging flow with 22 inline comments across three change requests, catching an open SSRF, secret-name injection, partner enumeration and a key collision that would have failed every message, before merge",
        "Built an analytics pipeline for a Solr index now holding nearly 80M transactions, with 15-minute to 7-day windows and nonblocking TigerGraph writes, added ML anomaly alerts with LLM summaries, and drove 15 of 19 production releases for the service",
        "Built an agentic integration planner with Claude and read-only MCP tools that turns requirements into schema-valid JSON configs, with a live-model evaluation harness, and prototyped a LangGraph debugger gated by human approval and a config version check",
      ],
      compnay_link: "https://www.apple.com/",
      technologies: "Java, Quarkus, Apache Camel, Kafka, Oracle, Apache Solr, TigerGraph, LangGraph, MCP",
      isPresent: true
    },
    {
      id: 2,
      position: "Software Engineer Intern",
      company: "Cummins Inc.",
      start: new Date("2023-05-01"),
      end: new Date("2024-01-01"),
      points: [
        "Built enterprise RAG applications with custom document-processing and retrieval pipelines to ground answers in source passages",
        "Reduced LLM token usage by tuning document chunk sizes, assembling context from retrieved passages, and refining model prompts",
        "Migrated legacy SQL data to Amazon DynamoDB using Java middleware and built and deployed Spring Boot REST APIs",
      ],
      compnay_link: "https://www.cummins.com/support/digital-products-and-services-support",
      technologies: "Java, Spring Boot, REST APIs, RAG, AWS, Amazon DynamoDB, SQL",
      isPresent: false
    },
    {
      id: 3,
      position: "Software Development Engineer",
      company: "Mindbody",
      start: new Date("2022-01-01"),
      end: new Date("2022-08-01"),
      points: [
        "Reduced checkout time by an average of 1.8 seconds by using React Redux and React Hooks and optimizing TypeScript code",
        "Prototyped a no-code page builder with React, ASP.NET, and MongoDB so users could create static web pages from predefined templates",
      ],
      compnay_link: "https://co.mindbodyonline.com/",
      technologies: "C#, ASP.NET, TypeScript, React, Redux, React Hooks, MongoDB, Microservices",
      isPresent: false
    },
    {
      id: 4,
      position: "Software Development Engineer",
      company: "Solocl Technologies (now PolymathAI)",
      start: new Date("2021-01-01"),
      end: new Date("2022-01-01"),
      points: [
        "Built the first releases of two mobile applications in Dart and Flutter and published both Android apps on the Google Play Store",
        "Reduced app latency by 20% with URL-based deep linking for navigation and database-driven pagination for data retrieval",
      ],
      compnay_link: "https://trypolymath.ai/",
      technologies: "Dart, Flutter, Node.js, Express.js, Firebase, GCP, Deep Linking, Pagination",
      isPresent: false
    }
];

export const TECHNICAL_SKILLS: Array<Skill> = [
	{
		title: "Languages & Frameworks",
		desc: "Java, Python, TypeScript, C#, Dart, Spring Boot, Quarkus, Apache Camel, ASP.NET, React, Node.js, Flutter",
	},
	{
		title: "Data & Infrastructure",
		desc: "SQL, Oracle, MongoDB, DynamoDB, Apache Solr, TigerGraph, Kafka, AWS, Docker, OAuth 2.0",
	},
	{
		title: "AI & Agent Engineering",
		desc: "LangGraph, MCP, LiteLLM, ReAct Agents, RAG, Structured Outputs, Human-in-the-Loop, LLM Evaluation",
	}
];

export const PROJECTS: Array<Project> = [
  {
    id: 9,
    title: "CleanRoom: Coding-Agent Patch Verifier",
    keywords: "Python, MCP, LiteLLM, Docker, pytest",
    github: "https://github.com/pranjal0207/CleanRoom",
    manuscript: null,
    points: [
      "Built a deterministic, cheat-resistant verifier for AI coding agents (Python and pytest, no LLM judge): patches are graded in separate Docker workers with no network, seccomp and resource limits, and the verdict is computed outside the worker and fails closed",
      "Built two process-isolated MCP servers on the official SDK (11 schema-validated tools, async verify API) so the agent cannot call the grader, smoke-tested them from Claude Code, and added a 213-line LiteLLM ReAct agent for Claude Sonnet 5.5 with offline tests only",
      "Verified locally with a 23-fixture suite that caught or contained 22 of 22 scripted attacks (test edits, hardcoding, prompt injection, MCP misuse) and left the clean control unflagged, and caught a scripted cheater over MCP in 1.5 s with no API key",
    ]
  },
  {
    id: 1,
    title: "Real-Time Document Collaboration Platform",
    keywords: "Go, gRPC, WebSocket, AWS, Docker, Protocol Buffers, Next.js",
    github: "https://github.com/pranjal0207/collaborative-doc-platform",
    manuscript: null,
    points: [
      "Built a collaborative document editor in Go that streams edits and user activity over WebSocket connections to other connected users",
      "Used gRPC and Protocol Buffers for service communication, stored documents in DynamoDB, and deployed the service in Docker on EC2",
    ]
  },
	{
    id: 2,
    title: "StreamCraft - Video Streaming Service",
    keywords: "Javascript, AWS (S3, DynamoDB, Lamda, CloudFront), Kafka",
    github: "https://github.com/pranjal0207/stream-craft-client",
    manuscript: null,
    points: [
      "Increased concurrent upload capacity by 30% & reduced processing time, by integrating AWS SQS for efficient uploads to S3",
      "Reduced data sync time by 15% using DynamoDB and Lambda, enhancing event-driven triggers & real-time handling",
      "Introduced real-time alerts for video creators via Kafka, thus increasing user engagement in terms of comments and likes",
      "Enhanced video playback quality by coupling AWS S3 with CloudFront, ensuring high-quality content delivery to end-users"
    ]
  },
  {
    id: 3,
    title: "Job Description Summarization Plugin",
    keywords: "Flask, Generative AI, Large Langauge Models, AWS",
    github: null,
    manuscript: null,
    points: [
      "Developed browser plugin for summarizing job descriptions & identifying key skills, using Falcon 7B (Large Language Model)",
      "Employed Flask for LLM interactions and Node.js with Express.js for managing other backend services, hosted on AWS",
      "Enhanced plugin scalability and reliability by using AWS EC2 for hosting and AWS Lambda for asynchronous operations",

    ]
  },
  {
    id: 4,
    title: "CROWD - A Social Network Application",
    keywords: "MongoDB, Express.js, React, Node.js (MERN)",
    github: "https://github.com/pranjal0207/crowd",
    manuscript: null,
    points: [
      "Built full-stack social media application using MERN stack, enabling user registration and login, & dynamic real-time updates",
      "Designed a responsive and engaging frontend with ReactJS, integrated with an Express.js API for user activity handling",
      "Utilized MongoDB’s NoSQL flexibility for efficient, scalable management and quick retrieval of user data, posts, and comments",

    ]
  },
  {
    id: 5,
    title: "Stock Portfolio Management",
    keywords: "Java, MVC, SQL, Object-Oriented Programming & Design",
    github: "https://github.com/pranjal0207/portfolio-manager",
    manuscript: null,
    points: [
      "Developed a real-time stock portfolio management application in Java, achieving robust and scalable design by implementing MVC architecture with design patterns like Factory and Singleton, adhering to SOLID principles",
      "Attained 97% code coverage and minimized potential defects by rigorously writing JUnit tests for functionality testing",
      "Ensured efficient data caching and accessibility by fetching real-time stock data using the Alphavantage API, storing it in SQL, and employing programming constructs like stored procedures, functions, and triggers", 
    ]
  },
  {
    id: 6,
    title: "Credit Worthiness of a Customer",
    keywords: "Self-supervised Machine Learning, Binary Classification Model",
    github: "https://github.com/pranjal0207/credit-worthiness-of-customer",
    manuscript: null,
    points: [
      "Increased concurrent upload capacity by 30% & reduced processing time, by integrating AWS SQS for efficient uploads to S3",
      "Reduced data sync time by 15% using DynamoDB and Lambda, enhancing event-driven triggers & real-time handling",
      "Introduced real-time alerts for video creators via Kafka, thus increasing user engagement in terms of comments and likes",
      "Enhanced video playback quality by coupling AWS S3 with CloudFront, ensuring high-quality content delivery to end-users"
    ]
  },
  {
    id: 7,
    title: "Face Mask Detection and Face Recognition",
    keywords: "Computer Vision, Deep Learning",
    github: "https://github.com/TY-Project-Group/Web-based-system-for-face-mask-detection-and-face-recognition",
    manuscript: "https://www.ijariit.com/manuscripts/v7i4/V7I4-1684.pdf",
    points: [
      "Optimized ResNet101 architecture to accurately detect face masks over faces, achieving a remarkable 99% detection accuracy",
      "Implemented a Deep Metric Learning network with ResNet-34 architecture, for recognizing individuals’ faces with precision",
    ]
  },
  {
    id: 8,
    title: "Tool for Automatic Question Generation",
    keywords: "Natural Language Processing, NLTK, SpaCy",
    github: "https://github.com/pranjal0207/Automatic-Question-Generator",
    manuscript: "https://www.irjet.net/archives/V8/i9/IRJET-V8I9249.pdf",
    points: [
      "Attained 87% accuracy in identifying answer phrases using a Gaussian Naive Bayes classifier on the SQuAD 1.0 dataset",
      "Utilized word embeddings and cosine similarity to generate distractors for the questions, enhancing the tool’s robustness",
    ]
  },
];