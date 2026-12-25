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
  points: Array<string>;
  compnay_link: string;
  technologies: string;
} & ({ isPresent: true; end: null } | { isPresent: false; end: Date });

type Education = {
  school: string;
  location: string;
  degree: string;
  gpa: string;
  dates: string;
};

type Skill = {
  title: string;
  desc: string;
}

type AlsoBuilt = {
  title: string;
  keywords: string;
  blurb: string;
  github: string | null;
  manuscript: string | null;
};

const DESCRIPTION = "Software Engineer II at Apple, building backend systems and AI agents. Case studies of systems I have built: the design decision, the alternatives I rejected, what each choice costs, and where it breaks.";

export const siteConfig: Config = {
  title: "Pranjal Rane",
  description: DESCRIPTION,
  lang: "en-GB",
  profile: {
    author: "Pranjal Rane",
    description: DESCRIPTION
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
    title: "Work",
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
    title: "Notes",
    path: "/notes",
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
      end: null,
      points: [
        "Co-architected a B2B platform to retire legacy middleware and turn partner onboarding from a code release into JSON config, enabling solution engineers to launch 20 integrations for 10 partners in 30 days, where one previously took about a month",
        "Built the platform's asynchronous Kafka workflows in Java (Quarkus, Camel), shipped to production with restart recovery, Oracle transaction state and per-step retry/skip policies, plus fan-out and fan-in routers for JSON and XML files",
        "Led the platform's design work: wrote high- and low-level design docs, chose the Java runtime after load tests, presented error-handling and cache designs, took caching through SRE review and designed a partner team's runtime API contract",
        "Eliminated about 90% of per-transaction database, credential and token lookups by architecting and owning a per-pod cache with Kafka broadcast invalidation and TTL fallback, so load stayed flat as integrations grew from 1 to 20 on the same infrastructure",
        "Halved transaction intake time before async processing (p95 from over 30 s to under 15 s, average from 6.8 s to about 3 s; validated in production) by removing a duplicate upload and blocking audit writes, so partners saw fewer failures and retries",
        "Built an analytics pipeline for an Apache Solr index of nearly 80M transactions, with 15-minute to 7-day windows and nonblocking TigerGraph writes, and added ML anomaly alerting with replayable Kafka intake and LLM summaries",
        "Built an agentic integration planner that uses Claude and read-only MCP tools to turn requirements into schema-valid JSON, added a live-model evaluation harness and prototyped a LangGraph debugger with human-in-the-loop fix approval",
        "Drove 15 of 19 production releases of the analytics service, and wrote the B2B platform's first production runbook, its gated release plan and the go-live plan that put it on five stacks in two AWS regions, with rollback to the prior version",
        "Co-presented a two-day knowledge transfer on the platform and its Kubernetes runtime, wrote its onboarding guide, mentored a new hire and led delivery through multiple contractor engineers, from design to code review",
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
        "Built enterprise RAG applications with custom document-processing and retrieval pipelines, and reduced LLM token usage by tuning document chunk sizes, assembling context from retrieved passages and refining model prompts",
        "Migrated legacy SQL data to Amazon DynamoDB using Java middleware; built and deployed Spring Boot REST APIs",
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
		desc: "Java, Python, Go, TypeScript, C#, Dart, Spring Boot, Quarkus, Apache Camel, ASP.NET, React, Node.js, Flutter, gRPC",
	},
	{
		title: "Data & Infrastructure",
		desc: "SQL, Oracle, MongoDB, DynamoDB, Apache Solr, TigerGraph, Kafka, Protobuf, AWS, Docker, Kubernetes, OAuth 2.0",
	},
	{
		title: "AI & Agent Engineering",
		desc: "LangGraph, MCP, LiteLLM, ReAct Agents, RAG, Structured Outputs, Human-in-the-Loop, LLM Evaluation",
	}
];

export const EDUCATION: Array<Education> = [
  {
    school: "Northeastern University",
    location: "Boston, USA",
    degree: "MS in Computer Science",
    gpa: "3.9/4.0",
    dates: "September 2022 - August 2024",
  },
  {
    school: "University of Pune",
    location: "India",
    degree: "BS in Computer Engineering",
    gpa: "3.88/4.0",
    dates: "May 2022",
  },
];

// Smaller projects, one line each. The four with full case studies live in
// src/content/projects. Numbers are left out unless the repo or paper backs them.
export const ALSO_BUILT: Array<AlsoBuilt> = [
  {
    title: "CROWD, a social network",
    keywords: "MongoDB, Express.js, React, Node.js",
    blurb: "Full-stack social network: accounts, posts and friend lists on the MERN stack.",
    github: "https://github.com/pranjal0207/crowd",
    manuscript: null,
  },
  {
    title: "Credit worthiness of a customer",
    keywords: "Python, scikit-learn, Jupyter",
    blurb: "Notebook comparing classification algorithms for predicting credit card default on a Taiwan bank dataset.",
    github: "https://github.com/pranjal0207/credit-worthiness-of-customer",
    manuscript: null,
  },
  {
    title: "Face mask detection and face recognition",
    keywords: "ResNet101, ResNet-34, deep metric learning",
    blurb: "Web-based system that detects face masks and recognises faces; published as a paper.",
    github: "https://github.com/TY-Project-Group/Web-based-system-for-face-mask-detection-and-face-recognition",
    manuscript: "https://www.ijariit.com/manuscripts/v7i4/V7I4-1684.pdf",
  },
  {
    title: "Automatic question generation",
    keywords: "NLTK, SpaCy, Gaussian Naive Bayes",
    blurb: "Generates questions from scanned notes by picking answer phrases with a Gaussian Naive Bayes classifier and building distractors from word embeddings; published as a paper.",
    github: "https://github.com/pranjal0207/Automatic-Question-Generator",
    manuscript: "https://www.irjet.net/archives/V8/i9/IRJET-V8I9249.pdf",
  },
  {
    title: "Job description summarisation plugin",
    keywords: "Flask, Falcon 7B, AWS",
    blurb: "Browser plugin that summarises job descriptions and pulls out key skills with a Falcon 7B model behind a Flask service. Not open source.",
    github: null,
    manuscript: null,
  },
];
