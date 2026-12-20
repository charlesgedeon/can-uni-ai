# Re-check of diffs that touched the old 20,000-character cap

Written by `tools/recheck-truncated-diffs.js` (an automated script, not checked by a person). Run it again to reproduce: `node tools/recheck-truncated-diffs.js`.

4 logged changes had a saved text of 20,000 characters or more on at least one side.

## 2026-12-09-R052, McGill University

- Diff: [history/diffs/2026-12-09/R052.diff](../../history/diffs/2026-12-09/R052.diff)
- Compared: 2026-12-04 → 2026-12-09 (page text from commits 9cd2839 and 9153d3c)
- Saved lengths: 20000 → 6557 (cut off: previous yes, new no)
- Result: **artifacts found**. 159 lines were reported; 146 remain under the new rule.

  Lines reported then that the cut alone can explain:

    - The use of generative artificial intelligence (AI) tools is strictly forbidden for use in the production of any written work in this course. While we will discu…
    + References
    + [1] Nigh, M. (2024). ChatGPT3 prompt engineering . [GitHub README, archived fork]. GitHub.
    + [2] Tech and Trends (2026). The C.R.I.S.P.E. framework: A structured prompt method for better AI outputs . Medium .
    + [3] Creasey, T. (2026). The Prosci AI integration framework .
    + McGill University is on land which has served and continues to serve as a site of meeting and exchange amongst Indigenous peoples, including the Haudenosaunee a…
    + McLennan Library Building 3415 McTavish Street Suite MS-12 (ground level), Montreal, Quebec H3A 0C8 | mcgill.ca/tap
    + Pagination
    + Previous Page
    + Consult discipline-specific Indigenous resources
    + Next Page
    + AI literacy and critical thinking

  Lines that remain:

    - See examples of how McGill instructors have incorporated statements on the use of generative AI in their course outlines .
    - Explore the new myCourses self-paced module: Generative AI for Teaching and Learning
    + No McGill policies or guidelines require or recommend that instructors use generative AI (gen AI). Teaching and Academic Programs (TAP) provides resources and s…
    + Read more about McGill's recommendations for the use of generative AI (select "Generative AI recommendations" tab) (presented by the Subcommittee on Teaching an…
    + Consult examples of how McGill instructors have incorporated statements on the use of gen AI in their course outlines .
    - Generative AI (gen AI) is a type of artificial intelligence that uses machine learning to create new types of media, including text, images, sound, and video. M…
    - Media
    - Example tools
    - Text
    - Copilot ( Secure version approved at McGill)
    - ChatGPT , Claude , Gemini (not approved for use at McGill)
    - Images
    - Copilot ( Secure version approved at McGill)
    - Adobe Firefly , Midjourney , DALL-E3 (not approved for use at McGill)
    - Sound
    - Copilot ( Secure version approved at McGill)
    - Voiceify (not approved for use at McGill)
    - Video
    - D-ID (not approved for use at McGill)
    - A secure version of Microsoft Copilot has been approved at McGill. Copilot is an AI chatbot tool integrated into Microsoft Edge and accessible from other browse…
    - Generative AI tools are built upon large language models ( LLM ) that have been trained on enormous corpora of information and are designed to respond to input …
    - Ethical use of generative AI
    - The development of generative AI has brought many ethical considerations that must be addressed with its use. The 2018 Montreal Declaration for a Responsible De…
    - The emergence of generative AI is leading to a process of reflection on the evolution of the concept of academic integrity. For any questions related to discipl…
    - McGill instructors should follow the same disciplinary procedures as for any other instance where there are concerns about academic integrity. To note: the ⁠ Co…
    - Instructors might be able to mitigate such cases by providing students with guidance about whether and how gen AI use is permitted in their courses. McGill stro…
    + Generative AI (gen AI) is a type of artificial intelligence that uses machine learning to create new media including text, images, audio, and video.
    + Gen AI tools are built upon large language models ( LLM ) that have been trained on enormous sets of information ("corpora") and are designed to respond to a us…
    + Microsoft Copilot is an AI tool integrated into Microsoft Edge (and accessible from other browsers) and is included as an Office 365 app. A secure version of Mi…
    + Back to top
    + How can generative AI be used in teaching and learning?
    + Instructors' use of gen AI tools in preparation for teaching and in the classroom can take any number of forms. For example, instructors can use gen AI to:
    + identify whether any required information is missing from their course outline, based on a comparison to the course outline template and guide
    + summarize common learning outcomes from similar courses at other universities (for example, if teaching a course for the first time), and consider this informat…
    + draft a lesson plan, given specific learning outcomes
    + draft a slide deck (or images or other presentation materials) and then review it for accuracy and refine it as needed
    + create sample texts for students to analyze
    + generate sample practice questions
    + design assessment tasks that are aligned with course learning outcomes
    + draft a rubric for an assessment task, based on the assessment task description and the course learning outcomes.
    + Some instructors may be interested in using gen AI in their assessment process . Giving the gen AI tool a prompt that is structured using the CRISPE framework […
    + Strategies also exist for students to use gen AI tools specifically to support their learning . For example, tools can be used to brainstorm ideas, create image…
    + Back to top
    + Reflection questions
    + Here are a few reflection questions that instructors can consider when making decisions about gen AI in teaching and learning:
    + What pedagogical purpose would gen AI serve in my course, if any, and how would its use support students in achieving the course learning outcomes? Based on my …
    + do without AI?
    + do with some AI involvement?
    + delegate to AI, and then validate the output? [3]
    + How might using gen AI support or interfere with the learning processes I want students to engage in?
    + Have I communicated my expectations about gen AI use to students in the course outline and/or in myCourses? Have I explained the rationale behind those expectat…
    + What questions can I anticipate from students about the extent to which gen AI is used or permitted in this course? How will I respond?
    + How might my decisions about gen AI use affect different students differently, including in terms of equity, accessibility, and access to technology?
    + How will I continue to center people in the learning process, fostering relationship-rich classrooms and reaffirming our collective humanity amidst rapid techno…
    - AI in academia: The end of the essay? (Maple League of Universities - YouTube video)
    - Infographic: Generative AI explained by AI (Visual Capitalist)
    - Teaching AI literacy: How to begin (Inside Higher Education)
    + 6 Tenets of postplagiarism: Writing in the age of artificial intelligence (Teaching and Leadership)
    + AI literacy series and generative AI resources for instructors
    + AI-generated content in the classroom: Considerations for course design (Illinois State University)
    + Artificial Intelligence (UNESCO)
    + Better prompting with Copilot - handout
    + Bloom's taxonomy revisited with AI (Oregon State University)
    + Generative AI perspectives and practices from McGill instructors across disciplines (podcast series)
    + McGill Library guide on artificial intelligence (McGill Library)
    + Teaching consultations (one-on-one meeting with a TAP staff member)
    + Teaching with AI: A practical guide to a new era of human learning (Bowen & Watson, 2024)
    + The science of learning meets AI: A practical faculty guide to purposeful integration, student engagement, and ethical practice (Ludwig & Zakrajsek, 2026)
    - How can generative AI be used in teaching and learning?
    - In May 2023, the Senate Subcommittee on Teaching and Learning (STL) created a working group to address the use of generative AI at McGill. The working group dra…
    - Many different strategies exist for using generative AI tools in course teaching. For example, instructors can use them to create sample texts for students to a…
    - Assessment is one facet of course design. The course design approach we promote at McGill suggests beginning with learning outcomes – what knowledge/skills/valu…
    - Specifically in online education, McGill promotes experiential learning activities that require students to apply skills, make decisions, and produce work simil…
    - It is important to note that students need AI literacy skills to responsibly use generative AI tools. These potentially new literacy skills could include elemen…
    - Avoid AI detection tools
    - AI detection tools are tools designed to identify content that is partially or wholly generated by AI. These tools (specifically regarding generated text) are u…
    - Note : McGill also does not recommend online proctoring .
    - Course outline statements
    - There should be no default assumption as to the use of generative AI tools. Therefore, McGill recommends that instructors explain to students in their course ou…
    - Monash University policy and practice guidance around acceptable and responsible use of AI technologies : See the Actions box and the section entitled Specify c…
    - University of Florida has an excellent AI resource page that shows concise examples of course outline statements and multiple categories of suggestions on how t…
    - University of Toronto syllabus language : This document provides suggestions for clarifying whether students can use generative AI tools; can use generative AI …
    - Update your course syllabus for ChatGPT (Medium): See the section entitled Before editing your syllabus and the one entitled Update your syllabus.
    - If you allow students to use generative AI tools in your course, provide guidance in your course outline for how students should acknowledge the use. Monash Uni…
    - Course outline statements from McGill instructors
    - The following examples demonstrate how some McGill instructors have communicated their expectations, requirements, and/or limitations regarding the use of gener…
    - Dr. Véronique Brulé
    - Dr. Véronique Brulé (Course coordinator), Fundamentals of Genetics and Genomics (BIOL 302)
    - The use of generative AI is permitted in this course as a study aid, particularly for generating practice problems and summarizing concepts. The instructional t…
    - Dr. Véronique Brulé and Dr. Armin Yazdani
    - Dr. Véronique Brulé and Dr. Armin Yazdani (Course coordinators), Undergraduate Research Projects in Teaching and Learning (Independent study) (FSCI 396/397)
    - If you choose to use generative AI tools to aid in any of your FSCI 396/397 assignments in any way, it is expected that gen AI tools will be properly referenced…
    - Dr. Jasmin Chahal
    - Dr. Jasmin Chahal (course instructor), Laboratory in Microbiology (MIMM 212)
    - NOTE – Generative AI usage beyond [the designated] assignment: Generative AI resources are changing the way we work. For this course, it is strongly recommended…
    - Dr. Emily MacLeod
    - Dr. Emily MacLeod (course instructor), Educational Implications of Social Theory (EDER 608)
    - Using Generative AI (Gen AI) for assignments: In this course I am using a three-tier categorisation for using Generative AI (Gen AI) in student assessments. The…
    - AI CATEGORY Green: There are no assignments with an AI category rating of green in this course.
    - AI CATEGORY Amber: Where an assignment has an AI category rating of Amber, this means that you are permitted to use Gen AI tools in an assistive role should you…
    - AI CATEGORY Red: Where an assignment has an AI category of Red, this means that Gen AI cannot be used in this assignment. Where appropriate, you are still permi…
    - If you choose to use Gen AI, you should always take a critical approach to the use of any output from a Generative AI tool. Gen AI tools can create content that…
    - When you use Gen AI tools to support your work, you should always save copies of the outputs that the Gen AI tool produces for you. You may be asked to provide …
    - To minimize data protection and privacy risks, all staff and students should use Microsoft Copilot for university work. For more information please see McGill's…
    - Finally, I welcome conversations if you have ideas for how to make the most of Gen AI in future assignments.
    - Please use the following convention to cite any content generated using Gen AI:
    - I acknowledge the use of [insert AI system(s) and link] to [specific use of generative artificial intelligence]. The prompts used include [list of prompts]. The…
    - e.g., I acknowledge the use of Copilot ( https://m365.cloud.microsoft/chat ) to generate materials for background research and self-study in the drafting of thi…
    - This statement was developed through discussion with colleagues and with inspiration from these resources: Arizona State University and the University of Leeds …
    - Prof. Anthony C. Masi
    - Prof. Anthony C. Masi, Cross-Cultural Management (ORGB 380)
    - Course AI Charter
    - Why this charter?
    - Generative AI tools (e.g., Copilot, ChatGPT, Gemini, Claude, etc.) have very quickly become part of the working reality of managers, consultants, teachers, and …
    - This charter explains how AI may and may not be used in student work for this course. At the present time, other professors may have established different guide…
    - Core principles
    - Thinking first, tools second. You are expected to do your own reading, note-taking, and reasoning first. If you use AI, it should be to clarify, challenge, or r…
    - AI is a support, not an author. AI can assist you (like a calculator or grammar checker), but under no circumstances should AI tools be the primary creator of t…
    - No fake data or sources. You may not use AI to invent interviews, survey responses, observations, or references and present them as real. Remember, as good as s…
    - Transparency is mandatory. For every submitted assignment, students must include a short "AI Use Statement" describing whether and how you used AI. Concealing s…
    - You remain responsible. You are responsible for the accuracy, originality, and argumentation of all submitted work, regardless of whether AI tools were involved…
    - Acceptable uses (with disclosure)
    - Examples of generally acceptable uses after you have done your own initial work :
    - Clarifying concepts: "Here is my definition of cultural metacognition. Can you put it into simpler language?"
    - Checking understanding of an article you have read: "I think the main arguments are X and Y. What am I missing?"
    - Brainstorming counterarguments or additional perspectives on points you have already written.
    - Getting suggestions for improving clarity, structure, or grammar in a draft you wrote on your own.
    - Generating practice questions for self-testing (not for submission).
    - You must still read critically and decide what to accept and what to reject.
    - Unacceptable uses
    - Examples of uses that are not permitted :
    - Asking AI to "write my thought questions or my article critique or our group case analysis and presentation or our team research paper" and/or submitting such t…
    - Using AI summaries of articles instead of reading the article yourself.
    - Having AI invent "data" (interview transcripts, survey results, observation notes) or realsounding references that you have not read and verified.
    - Using AI during closed-book or in-class assessments where it is not explicitly allowed.
    - These potential uses fall under academic misconduct because they misrepresent someone else's (or something else's) work as your own.
    - AI Use Statements
    - For each major assignment in this course (thought questions, article critique, case, research paper), you must include a short, carefully labelled " AI Use Stat…
    - AI Use Statements will be graded for honesty and thoughtfulness, not for "using" or "not using" AI per se.
    - When in doubt
    - If you are not sure whether a particular use of AI is acceptable:
    - Ask me before proceeding
    - Err on the side of more disclosure, not less .
    - Using AI thoughtfully and transparently is part of the skill sets that this course aims to develop.
    - Prof. Heidi Wendt
    - Prof. Heidi Wendt, Classics Honours Seminar (CLAS 500) and Formation of the New Testament (RELG 311)

## 2026-12-09-R170, University of Ottawa

- Diff: [history/diffs/2026-12-09/R170.diff](../../history/diffs/2026-12-09/R170.diff)
- Compared: 2026-12-09 → 2026-12-09
- Saved lengths: 20000 → 20000
- Result: **not rebuilt**: the previous text (fetched 2026-12-09) is not in git history (two runs on the same day)

## 2026-12-14-R010, Simon Fraser University

- Diff: [history/diffs/2026-12-14/R010.diff](../../history/diffs/2026-12-14/R010.diff)
- Compared: 2026-12-10 → 2026-12-14 (page text from commits 9153d3c and 541243c)
- Saved lengths: 20000 → 20000 (cut off: previous yes, new yes)
- Result: **artifacts found**. 5 lines were reported; 3 remain under the new rule.

  Lines reported then that the cut alone can explain:

    - In
    + Information Technology

  Lines that remain:

    - Connections & Contacts Units & Departments
    - Indigenous Scholars
    + Connections & Contacts Indigenous Scholars

## 2026-12-14-R038, Toronto Metropolitan University

- Diff: [history/diffs/2026-12-14/R038.diff](../../history/diffs/2026-12-14/R038.diff)
- Compared: 2026-12-10 → 2026-12-14 (page text from commits 9153d3c and 541243c)
- Saved lengths: 20000 → 20000 (cut off: previous yes, new yes)
- Result: **artifacts found**. 9 lines were reported; 2 remain under the new rule.

  Lines reported then that the cut alone can explain:

    - (google doc) Assessment Strategies for Academic Integrity in the Age of Generative AI (external link)
    - Strategies for validating learning and securing assessments regardless of course policies on genAI
    - (google doc) Ethical Considerations for Teaching with GenAI (external link)
    - This guide focuses on outlining principles for teaching in an age of genAI that emphasize care for students and instructors
    - Generative AI LibGuide
    - Part of the library's Research Guide series with new information on Gemini citations, critically evaluating Gemini o
    + (google doc) Assessment Strategies for Academic Integrity in the Age of G

  Lines that remain:

    + TMU Generative AI Leadership Task Force Report
    + A report from the Leadership Task Force on GenAI proposing a set of institutional principles and a framework for adaptation to AI that provides structure rooted…
