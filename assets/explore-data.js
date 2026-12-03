/* ------------------------------------------------------------------
   explore-data.js — the five questions where Canadian universities
   disagree, with each institution's position and the quote behind it.
   Every quote is copied from the insights in data/insights.csv
   (I008, I010–I013), which were checked word for word on 3 Dec 2026.
   PROTOTYPE ONLY: used by the explore-*.html mockups.
   ------------------------------------------------------------------ */
const QUESTIONS = [
  {
    id: "silent", insight: "I010",
    ask: "If the course outline says nothing about AI, can a student use it?",
    short: "Syllabus silent on AI",
    sides: { yes: "Allowed unless banned", no: "Banned unless allowed", mid: "Somewhere in between" },
    split: ["York University", "Toronto Metropolitan University"],
    kicker: "Two universities, same city, opposite defaults.",
  },
  {
    id: "grammarly", insight: "I011",
    ask: "Does Grammarly count as AI?",
    short: "Grammarly",
    sides: { yes: "Exempt or allowed", no: "Counted as AI, possible misconduct", mid: "Both answers on one page" },
    split: ["University of Calgary", "Toronto Metropolitan University"],
    kicker: "The tool almost every student uses is fine in one course and an offence in another.",
  },
  {
    id: "grading", insight: "I012",
    ask: "Can instructors use AI to grade or give feedback?",
    short: "AI in grading",
    sides: { yes: "Go ahead", no: "Don't", mid: "Feedback maybe, grades no" },
    split: ["University of Guelph", "Saint Mary’s University"],
    kicker: "The rules for instructors are as split as the rules for students.",
  },
  {
    id: "optout", insight: "I013",
    ask: "Can a student refuse to use AI when a course requires it?",
    short: "Opting out of AI",
    sides: { yes: "Yes, no questions asked", no: "", mid: "Only with a reason or approval" },
    split: ["Brock University", "University of Northern British Columbia"],
    kicker: "A principled objection is enough at one university, and may not be at another.",
  },
  {
    id: "agents", insight: "I008",
    ask: "What happens if an AI agent does the coursework?",
    short: "AI agents",
    sides: { yes: "", no: "Treated as cheating or an IT violation", mid: "Defined or discussed" },
    split: null,
    kicker: "Only 7 of the 75 institutions with guidance have written about AI agents.",
  },
];

/* side: "yes" | "no" | "mid" — wording follows the insight's own headings */
const POSITIONS = {
  "York University": {
    silent: ["yes", "By default, any documented use of GenAI is not a breach of academic integrity unless that use has been explicitly prohibited by the instructor.", "https://www.yorku.ca/teachingandlearning/gen-ai/for-students/"],
  },
  "Toronto Metropolitan University": {
    silent: ["no", "Unless explicitly stated by the instructor, students should assume that using AI to complete assessments is prohibited.", "https://torontomu.ca/academicintegrity/ai"],
    grammarly: ["no", "Lists “Grammarly, Quillbot, ChatGPT, ParaphraserAI, DeepL Translator, Google Translate” as tools professors might consider misconduct on a graded assessment.", "https://torontomu.ca/academicintegrity/ai", true],
    grading: ["no", "Instructors are advised not to use GenAI tools to generate formative or summative feedback directly on student assessments or to generate quantitative grades.", "https://www.torontomu.ca/centre-for-excellence-in-learning-and-teaching/teaching-resources1/generative-artificial-intelligence/"],
  },
  "Capilano University": {
    silent: ["no", "Generative AI should only be used in a course when an instructor has given explicit permission.", "https://cte.capilanou.ca/student-resources/generative-ai-faq-for-students/"],
  },
  "University of the Fraser Valley": {
    silent: ["no", "Students should not use AI for generating or completing assigned tasks unless explicitly permitted by the instructor within their course.", "https://www.ufv.ca/teaching-and-learning/artificial-intelligence/"],
    optout: ["yes", "Provide alternative means to complete assignments that meet learning outcomes to students who opt out of using AI.", "https://www.ufv.ca/media/assets/teaching--learning-centre/forms/AI-Guidelines-21-01-2026.pdf"],
    agents: ["mid", "Explains the difference between generative AI, which creates content, and agentic AI, which takes actions.", "https://www.ufv.ca/teaching-and-learning/artificial-intelligence/", true],
  },
  "École de technologie supérieure": {
    silent: ["no", "Interdit leur usage sans autorisation explicite de l'enseignant ou de l'enseignante.", "https://etsmtl.libguides.com/IAG"],
  },
  "University of Ottawa": {
    silent: ["mid", "If no specific policy exists for class work, the use of generative AI or consultation will be considered similar to peer assistance. (Faculty of Medicine graduate studies)", "https://www.uottawa.ca/faculty-medicine/graduate-postdoctoral/research-writing-guidelines/policy-ai-llm-usage", true],
    grading: ["mid", "Approval from the course coordinator is required for the use of AI/LLM support in grading coursework, assignments, or exams. (Faculty of Medicine graduate studies)", "https://www.uottawa.ca/faculty-medicine/graduate-postdoctoral/research-writing-guidelines/policy-ai-llm-usage", true],
  },
  "McGill University": {
    silent: ["mid", "There should be no default assumption as to the use of generative AI tools.", "https://teachingkb.mcgill.ca/tlk/using-generative-ai-in-teaching-and-learning"],
  },
  "University of Northern British Columbia": {
    silent: ["mid", "Tells instructors that students “might reasonably assume its use is not restricted”, and tells students to “assume use of GenAI might be restricted”, on the same page.", "https://www.unbc.ca/provost/guidance-acceptability-using-generative-ai-coursework", true],
    optout: ["mid", "Students might only reasonably expect an instructor to provide an alternative assignment … if they can present clear and reasonable rationale as to why they are not able to use the tool.", "https://www.unbc.ca/provost/guidance-acceptability-using-generative-ai-coursework"],
  },
  "University of Lethbridge": {
    grammarly: ["no", "A sample outline statement: “From Grammarly and ChatGPT … I will therefore treat any use of AI as an academic offense, including an automatic zero on the assignment.”", "https://www.ulethbridge.ca/teachingcentre/ai-not-allowed-course-outline-statements", true],
  },
  "University of Guelph": {
    grammarly: ["no", "The library files it with generative AI: “Text: ChatGPT, Grammarly, Jasper”.", "https://guides.lib.uoguelph.ca/GenAIStudents", true],
    grading: ["no", "Substantive academic evaluations should never be made independently by AI: a grade is a human decision at this University.", "https://otl.uoguelph.ca/teaching-assessment-resources/teaching-context-ai/provisional-recommendations-use-generative-ai"],
  },
  "University of Calgary": {
    grammarly: ["yes", "Graduate guidelines restrict AI in academic writing “with the exception of spell-checkers like Grammarly”.", "https://grad.ucalgary.ca/current-students/important-resources-and-supports/graduate-ai-guidelines", true],
  },
  "Carleton University": {
    grammarly: ["yes", "It is not necessary to document the use of AI for the permitted purposes listed above. (Grammar and spell checking with Grammarly, Word Editor or Copilot)", "https://carleton.ca/ai/sample-syllabus-statements/", true],
    optout: ["yes", "Respect the right to opt out of AI use.", "https://carleton.ca/ai/wp-content/uploads/sites/106/2026/04/AI-Framework-for-Carleton-University.pdf"],
    agents: ["mid", "Its AI Framework defines agentic AI and frames its guidance broadly enough to cover it.", "https://carleton.ca/ai/wp-content/uploads/sites/106/2026/04/AI-Framework-for-Carleton-University.pdf", true],
  },
  "University of Regina": {
    grammarly: ["mid", "One sample says Grammarly “would undermine these objectives”; another on the same page says “You may use AI tools such as Grammarly or Microsoft Copilot to proofread”.", "https://www.uregina.ca/generative-ai-hub/instructor-resources.html", true],
  },
  "Université du Québec à Montréal": {
    grading: ["no", "Pourquoi le corps enseignant devrait éviter d'utiliser les outils d'IA pour l'évaluation de l'apprentissage.", "https://enseigner.uqam.ca/ia-enseignement/conseils-ressources/"],
  },
  "University of Windsor": {
    grading: ["mid", "AI “should not be used to provide grades (letter or numeric) for student work”, and “Students should have the ability to opt-out of receiving AI generated feedback.”", "https://www.uwindsor.ca/ai/303/generative-ai-faculty", true],
  },
  "University of Saskatchewan": {
    grading: ["yes", "You are responsible for assessing student work, feedback quality, and establishing student grades, although you can be supported by AI.", "https://ai.usask.ca/responsible-use/educator-guidelines-for-ai.php"],
  },
  "Saint Mary’s University": {
    grading: ["yes", "Give better feedback: AI tools can help you provide personalized comments on student work.", "https://studio.smu.ca/ai-in-teaching-and-learning"],
  },
  "Brock University": {
    optout: ["yes", "A statement that students may opt out of any GenAI activity and that alternatives are available.", "https://brocku.ca/pedagogical-innovation/resources/guidance-on-chatgpt-and-generative-ai/"],
    agents: ["no", "Using ChatGPT's agent mode or other agentic tools to access Brightspace breaks Brock's IT Acceptable Use Policy, on top of the academic integrity policy.", "https://brocku.ca/teaching-learning/wp-content/uploads/sites/30/TLPC-November-2026-principles-for-assessment-in-the-era-of-AI-Final.pdf?x59734", true],
  },
  "University of Prince Edward Island": {
    optout: ["mid", "With the approval of the course instructor, students may opt out of learning activities or assessments that require the use of Generative AI.", "https://sites.google.com/view/instructional-resources/guidance-on-using-generative-ai-in-teaching-and-learning"],
    agents: ["mid", "Explains the difference between generative AI and agentic AI.", "https://sites.google.com/view/instructional-resources/spotlights/guidance-on-gen-ai", true],
  },
  "Queen’s University": {
    agents: ["no", "Using an agent to complete coursework is “functionally indistinguishable from contract cheating”: “the departure lies in the delegation”.", "https://www.queensu.ca/provost/teaching-and-learning/teaching-and-learning-communications/statements", true],
  },
  "MacEwan University": {
    agents: ["mid", "The library has added a section on AI agents.", "https://libguides.macewan.ca/ai/ethical/academic_integrity", true],
  },
  "University of Victoria": {
    agents: ["mid", "The library has added a section and workshops on AI agents.", "https://libguides.uvic.ca/AI_Tools", true],
  },
};
/* A 4th element of true means the text is a paraphrase from the insight
   with the quoted parts in curly quotes, not a single verbatim quote. */
