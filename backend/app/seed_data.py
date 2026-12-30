"""Canonical skill taxonomy, career role frameworks and deterministic skill matching."""
import re

SKILL_TAXONOMY: dict[str, list[str]] = {
    "Programming": ["Python", "JavaScript", "TypeScript", "Java", "C++", "SQL", "Bash"],
    "Frontend": [
        "HTML/CSS",
        "React",
        "Next.js",
        "Vue.js",
        "Tailwind CSS",
        "UI/UX Design",
        "Responsive Design",
        "Web Accessibility",
        "State Management",
        "Vite",
    ],
    "Backend": [
        "Node.js",
        "Express.js",
        "FastAPI",
        "Django",
        "REST APIs",
        "GraphQL",
        "Authentication & Authorization",
        "Microservices",
        "WebSockets",
    ],
    "Data & AI": [
        "Data Analysis",
        "Pandas",
        "NumPy",
        "Excel",
        "Power BI",
        "Tableau",
        "Data Visualization",
        "Statistics",
        "Data Cleaning",
        "Machine Learning",
        "Deep Learning",
        "NLP",
        "TensorFlow",
        "PyTorch",
        "Scikit-learn",
        "MLOps",
    ],
    "Cybersecurity": [
        "Network Security",
        "Threat Analysis",
        "SIEM",
        "Incident Response",
        "Linux",
        "Penetration Testing",
        "Cryptography",
        "Cloud Security",
        "Risk Assessment",
        "Wireshark",
        "OWASP Top 10",
    ],
    "Cloud & DevOps": ["Git", "Docker", "Kubernetes", "CI/CD", "AWS", "Azure", "Cloud Computing", "Software Testing"],
    "Professional": [
        "Project Management",
        "Communication",
        "Public Speaking",
        "Teamwork",
        "Problem Solving",
        "Leadership",
        "Technical Writing",
        "Agile/Scrum",
        "Research",
        "Time Management",
    ],
}

SKILL_CATEGORY: dict[str, str] = {
    skill: category for category, skills in SKILL_TAXONOMY.items() for skill in skills
}

SKILL_ALIASES: dict[str, str] = {
    "react.js": "React",
    "reactjs": "React",
    "react js": "React",
    "nextjs": "Next.js",
    "next js": "Next.js",
    "vue": "Vue.js",
    "vuejs": "Vue.js",
    "vue js": "Vue.js",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "html": "HTML/CSS",
    "css": "HTML/CSS",
    "html5": "HTML/CSS",
    "css3": "HTML/CSS",
    "html and css": "HTML/CSS",
    "ui/ux": "UI/UX Design",
    "ui design": "UI/UX Design",
    "ux design": "UI/UX Design",
    "user experience": "UI/UX Design",
    "responsive web design": "Responsive Design",
    "accessibility": "Web Accessibility",
    "a11y": "Web Accessibility",
    "state management": "State Management",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node js": "Node.js",
    "express": "Express.js",
    "expressjs": "Express.js",
    "rest api": "REST APIs",
    "restful api": "REST APIs",
    "restful apis": "REST APIs",
    "restful services": "REST APIs",
    "api development": "REST APIs",
    "authentication": "Authentication & Authorization",
    "authorization": "Authentication & Authorization",
    "auth": "Authentication & Authorization",
    "jwt": "Authentication & Authorization",
    "oauth": "Authentication & Authorization",
    "microservice": "Microservices",
    "websocket": "WebSockets",
    "web sockets": "WebSockets",
    "data analytics": "Data Analysis",
    "data analysis": "Data Analysis",
    "powerbi": "Power BI",
    "data visualisation": "Data Visualization",
    "data viz": "Data Visualization",
    "machine-learning": "Machine Learning",
    "ml": "Machine Learning",
    "artificial intelligence": "Machine Learning",
    "deep-learning": "Deep Learning",
    "natural language processing": "NLP",
    "scikit learn": "Scikit-learn",
    "sklearn": "Scikit-learn",
    "tf": "TensorFlow",
    "pytorch": "PyTorch",
    "ml ops": "MLOps",
    "cyber security": "Network Security",
    "cybersecurity": "Network Security",
    "information security": "Network Security",
    "infosec": "Network Security",
    "threat intelligence": "Threat Analysis",
    "security operations": "SIEM",
    "incident handling": "Incident Response",
    "ethical hacking": "Penetration Testing",
    "pen testing": "Penetration Testing",
    "penetration testing": "Penetration Testing",
    "owasp": "OWASP Top 10",
    "risk analysis": "Risk Assessment",
    "git/github": "Git",
    "github": "Git",
    "gitlab": "Git",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "continuous integration": "CI/CD",
    "amazon web services": "AWS",
    "microsoft azure": "Azure",
    "cloud": "Cloud Computing",
    "testing": "Software Testing",
    "qa": "Software Testing",
    "quality assurance": "Software Testing",
    "postgres": "SQL",
    "postgresql": "SQL",
    "mysql": "SQL",
    "sqlite": "SQL",
    "database design": "SQL",
    "databases": "SQL",
    "microsoft excel": "Excel",
    "spreadsheets": "Excel",
    "communication skills": "Communication",
    "public-speaking": "Public Speaking",
    "problem-solving": "Problem Solving",
    "team work": "Teamwork",
    "collaboration": "Teamwork",
    "agile": "Agile/Scrum",
    "scrum": "Agile/Scrum",
    "project planning": "Project Management",
    "technical documentation": "Technical Writing",
    "bash scripting": "Bash",
    "shell scripting": "Bash",
    "api testing": "Software Testing",
}

_ALIAS_PATTERN_CACHE: dict[str, re.Pattern[str]] = {}


def normalize_skill_name(raw: str) -> str:
    """Map an alias to its canonical display name, otherwise return cleaned input."""
    cleaned = " ".join((raw or "").split())[:60]
    if not cleaned:
        return ""
    canonical = SKILL_ALIASES.get(cleaned.casefold())
    if canonical:
        return canonical
    for name in SKILL_CATEGORY:
        if name.casefold() == cleaned.casefold():
            return name
    return cleaned


def alias_terms() -> list[tuple[str, str]]:
    """All matching terms (canonical names and aliases), longest first."""
    terms: dict[str, str] = {}
    for name in SKILL_CATEGORY:
        terms[name.casefold()] = name
    for alias, canonical in SKILL_ALIASES.items():
        terms[alias.casefold()] = canonical
    return sorted(terms.items(), key=lambda pair: len(pair[0]), reverse=True)


_TERMS = alias_terms()


def _term_pattern(term: str) -> re.Pattern[str]:
    pattern = _ALIAS_PATTERN_CACHE.get(term)
    if pattern is None:
        pattern = re.compile(r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])", re.IGNORECASE)
        _ALIAS_PATTERN_CACHE[term] = pattern
    return pattern


def match_skills(text: str, limit: int = 10) -> list[str]:
    """Return canonical skills explicitly mentioned in the supplied text."""
    if not text:
        return []
    found: list[tuple[int, str]] = []
    seen: set[str] = set()
    # Track matched character spans so shorter aliases inside a matched phrase do not double count.
    claimed_spans: list[tuple[int, int]] = []
    for term, canonical in _TERMS:
        for match in _term_pattern(term).finditer(text):
            if canonical in seen:
                continue
            start, end = match.span()
            if any(start >= a and end <= b for a, b in claimed_spans):
                continue
            seen.add(canonical)
            found.append((start, canonical))
            claimed_spans.append((start, end))
            if len(found) >= limit:
                return [name for _, name in sorted(found)]
    return [name for _, name in sorted(found)]


def skill_category(name: str) -> str:
    canonical = normalize_skill_name(name)
    return SKILL_CATEGORY.get(canonical, "General")


CATEGORY_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("Internship", ("internship", "intern ", "industrial training", "summer intern")),
    ("Hackathon", ("hackathon", "hackathon", "ideathon", "codefest", "makeathon")),
    ("Workshop", ("workshop", "bootcamp", "hands-on training", "hands on training", "masterclass")),
    ("Seminar", ("seminar", "webinar", "symposium", "guest lecture", "tech talk")),
    ("Competition", ("competition", "challenge", "contest", "olympiad", "quiz", "hackfest")),
    ("Online Course", ("online course", "coursera", "udemy", "edx", "nptel", "specialization", "course")),
    ("Certification", ("certification", "certified", "professional certificate", "credential")),
]


def infer_category(*texts: str) -> str:
    haystack = " ".join(t for t in texts if t).casefold()
    for category, keywords in CATEGORY_RULES:
        if any(keyword in haystack for keyword in keywords):
            return category
    return "Other"


ROLE_FRAMEWORK: list[dict] = [
    {
        "slug": "full-stack-developer",
        "name": "Full-Stack Developer",
        "icon": "layers",
        "description": "Build and ship complete web applications, from responsive interfaces and APIs to databases and deployment.",
        "skills": [
            "HTML/CSS",
            "JavaScript",
            "TypeScript",
            "React",
            "Node.js",
            "REST APIs",
            "SQL",
            "Git",
            "Authentication & Authorization",
        ],
    },
    {
        "slug": "frontend-developer",
        "name": "Frontend Developer",
        "icon": "layout-template",
        "description": "Craft accessible, responsive and performant user interfaces with modern component-driven tooling.",
        "skills": [
            "HTML/CSS",
            "JavaScript",
            "TypeScript",
            "React",
            "Tailwind CSS",
            "Responsive Design",
            "Web Accessibility",
            "UI/UX Design",
            "Git",
        ],
    },
    {
        "slug": "backend-developer",
        "name": "Backend Developer",
        "icon": "server",
        "description": "Design reliable APIs, data models and server-side systems with strong security and testing habits.",
        "skills": [
            "Python",
            "SQL",
            "REST APIs",
            "FastAPI",
            "Node.js",
            "Authentication & Authorization",
            "Docker",
            "Git",
            "Software Testing",
        ],
    },
    {
        "slug": "data-analyst",
        "name": "Data Analyst",
        "icon": "bar-chart-3",
        "description": "Turn raw data into clear decisions using querying, statistics, spreadsheets and visual storytelling.",
        "skills": [
            "SQL",
            "Python",
            "Excel",
            "Data Analysis",
            "Pandas",
            "Data Visualization",
            "Statistics",
            "Power BI",
            "Data Cleaning",
        ],
    },
    {
        "slug": "ai-ml-engineer",
        "name": "AI/ML Engineer",
        "icon": "brain-circuit",
        "description": "Build, evaluate and deploy machine learning systems that solve real problems responsibly.",
        "skills": [
            "Python",
            "Machine Learning",
            "Deep Learning",
            "PyTorch",
            "TensorFlow",
            "Scikit-learn",
            "NLP",
            "Data Analysis",
            "MLOps",
        ],
    },
    {
        "slug": "cybersecurity-analyst",
        "name": "Cybersecurity Analyst",
        "icon": "shield-check",
        "description": "Monitor threats, assess risk and help organisations respond to security incidents.",
        "skills": [
            "Network Security",
            "Threat Analysis",
            "SIEM",
            "Incident Response",
            "Linux",
            "Risk Assessment",
            "Cryptography",
            "OWASP Top 10",
            "Cloud Security",
        ],
    },
]
