# Fact sheet: P vs NP, and the November 2026 VP ≠ VNP proofs by Claude and OpenAI

Gathered 2026-12-02 from the sources listed at the bottom. The explainer may use
ONLY these facts (plus the standard maths in part A). Where sources disagree,
the safer version is given, or the point is marked as unclear. Part B was checked
against primary sources (the GitHub repositories, the papers, the Fortnow and
Aaronson blogs, claymath.org) wherever possible; what could not be checked is
marked UNCONFIRMED.

## A. The maths (standard textbook facts)

### Fast to solve vs fast to check
- **The question:** if a computer can quickly *check* an answer, can it also quickly *find* one?
- **"Fast" means polynomial time:** the number of steps grows like a power of the input size n (n², n³, ...).
    - Double the input, and the work goes up by a fixed factor (for n³, about 8 times).
    - The opposite is exponential time, like 2^n: add just ONE more item and the work doubles.
    - Example: for n = 100, n² is 10,000 steps, but 2^100 is about 1.3 × 10^30 steps. At a billion steps a second, that's about 40 trillion years, roughly 3,000 times the age of the universe.
- **P:** yes-or-no problems a computer can *solve* in polynomial time.
- **NP:** yes-or-no problems where a proposed answer can be *checked* in polynomial time. (NP stands for "nondeterministic polynomial time", not "not polynomial".)
- Every problem in P is also in NP (if you can solve it fast, you can check it fast). The open question is whether P = NP.
- **Clay's own example:** pick 100 students for a dorm out of 400 applicants, avoiding a list of pairs who must not room together. Checking a proposed list is easy; finding one seems to need a hopeless search.

### Concrete examples (all in NP)
- **Sudoku, made bigger:** on an n² × n² grid (9×9 is the case n = 3), checking a filled grid is easy. Solving it is NP-complete (Takayuki Yato and Takahiro Seta, 2003). Ordinary 9×9 Sudoku is a fixed size, so it doesn't count as "hard" in this theory.
- **Travelling salesman, yes/no version:** "Is there a round trip through all these cities shorter than L km?" Checking a given route is easy: add up the distances. This version is NP-complete.
- **SAT (Boolean satisfiability):** given a logic formula of true/false variables joined by AND, OR, NOT, is there a setting that makes it true? Checking a setting is easy. This was the first problem proved NP-complete.
- **Graph colouring:** can the dots of a network be coloured with 3 colours so that no two linked dots share a colour? With 2 colours it's easy; with 3 it's NP-complete.
- **Subset sum:** given a list of numbers, do some of them add up to exactly a target T? Checking a chosen set is easy; it's NP-complete. (A form of it, "knapsack", is on Karp's 1972 list.)
- **Factoring:** "does this number have a factor below k?" is in NP: you check by dividing.
    - It is NOT known to be NP-complete, and most experts think it isn't.
    - If it were NP-complete, NP would equal co-NP, which most experts think is false.
    - Peter Shor (1994) found a fast factoring algorithm for quantum computers.

### NP-complete: "if one is easy, all are easy"
- **NP-complete problems** are the hardest problems in NP: every NP problem can be translated into any one of them, and the translation is fast.
- So a fast algorithm for ANY single NP-complete problem would give fast algorithms for ALL problems in NP, and P = NP.
- And if just one of them is proved to have no fast algorithm, then none of them do, and P ≠ NP.
- **Stephen Cook (1971):** "The complexity of theorem-proving procedures", at the STOC conference. He showed SAT is NP-complete.
- **Leonid Levin**, in the Soviet Union, found the same idea independently (published 1973). The result is called the Cook–Levin theorem.
- **Richard Karp (1972):** "Reducibility Among Combinatorial Problems". He showed 21 well-known problems are NP-complete (among them Hamiltonian circuit, clique, chromatic number, knapsack). This showed NP-completeness is everywhere.
- Today thousands of problems are known to be NP-complete.

### Origins and fame
- **Kurt Gödel's letter, 20 March 1956,** to John von Neumann.
    - Gödel asked whether a machine could decide, in roughly linear or quadratic time, whether a proof of a given length exists.
    - If so, he said, much of mathematicians' work could be mechanised.
    - Von Neumann was already very ill with cancer and died in February 1957. He never answered.
    - The letter was only rediscovered in the late 1980s.
- **Clay Millennium Prize Problems:** seven problems announced on 24 May 2000 in Paris, 1 million US dollars each.
    - P vs NP is one of them.
    - Only one of the seven, the Poincaré conjecture, is listed as solved.
- **Still open:** Clay's P vs NP page labels it "Unsolved" (checked 2 December 2026).

### Why it matters
- **Cryptography (be careful here):**
    - Public-key cryptography (online banking, HTTPS) relies on problems that are easy to check but believed hard to solve. Those problems are in NP.
    - Secure cryptography needs P ≠ NP, but P ≠ NP alone isn't enough: crypto needs problems that are hard *on typical cases*, not just in the worst case.
    - P = NP would NOT automatically break everything in practice. A proof might not give an algorithm at all, or the algorithm might be "polynomial" yet hopelessly slow (n to the power 100, say).
    - RSA rests on factoring, which isn't known to be NP-complete. So a proof of P ≠ NP would not prove RSA safe.
- **Optimisation:** delivery routes, timetables, chip design and protein folding all contain NP-complete problems. Today they are tackled with shortcuts and approximations.
- **Mathematics itself:** checking a proof is fast. If P = NP, finding proofs of reasonable length could in principle be automated, which was Gödel's point.

### What experts believe
Bill Gasarch's polls of computer scientists:

| Poll | People answering | P ≠ NP | P = NP |
|---|---|---|---|
| 2002 (asked in 2001) | 100 | 61 (61%) | 9 (9%) |
| 2012 (asked in 2011) | 152 | 126 (83%) | 12 (9%) |
| 2019 (asked in 2018) | 124 | 109 (88%) | 15 (12%) |

- In 2019, among the people Gasarch counted as experts, 99% said P ≠ NP.
- (Wikipedia gives 151 for 2012; Gasarch's own paper says 152.)
- Most experts believe P ≠ NP, but belief is not proof.

### Why it's so hard: three "barriers"
Each is a proof that a whole family of methods can't settle P vs NP on its own.
- **Relativization (Theodore Baker, John Gill, Robert Solovay, 1975):** there are imaginary worlds with a "magic helper" (an oracle) where P = NP, and others where P ≠ NP. So any method that works the same in every such world can't decide the real question.
- **Natural proofs (Alexander Razborov and Steven Rudich, 1994):** most known lower-bound methods work by spotting a simple, common property of hard problems. Such a method strong enough to prove P ≠ NP would also break widely believed cryptography, so it almost certainly can't work.
- **Algebrization (Scott Aaronson and Avi Wigderson, 2008):** even the algebraic tricks that got around the first barrier hit a similar wall for P vs NP.

### The algebraic cousin: VP vs VNP (Leslie Valiant, 1979)
- **The model:** an algebraic circuit computes a formula using only +, × and constants. No bit tricks, no "if" statements, and it must work for every number, not just 0 and 1.
- **VP:** polynomials (formulas with many variables) that have small circuits, with size growing polynomially. This is the algebraic "P".
- **VNP:** polynomials you get by adding up a VP polynomial over all 0/1 choices of some extra variables. This is the algebraic "NP".
- **The determinant and the permanent:** both are built from the same grid of n × n numbers, using the same terms.
    - The determinant gives each term a + or − sign. It's easy: about n³ steps (Gaussian elimination).
    - The permanent gives every term a +. That one change seems to make it enormously harder: the best known methods take exponential time (Herbert Ryser, 1963).
    - In 1979 Valiant showed the permanent is complete for VNP, and that it is #P-complete: counting matches in a 0/1 grid is as hard as counting the solutions of any NP problem.
- **Valiant's conjecture (VP ≠ VNP):** the permanent has no small (polynomial-size) algebraic circuit.
- **A footnote:** in arithmetic where 1 + 1 = 0 ("characteristic 2"), plus and minus are the same, so the permanent IS the determinant and is easy. Results about the permanent therefore exclude that case. A cousin, the Hamiltonian cycle polynomial, is VNP-complete in every kind of arithmetic.
- **Why VP ≠ VNP would NOT settle P vs NP:**
    - Algebraic circuits are a weaker kind of computer. They can only add and multiply, and must work for all numbers. A real computer works on bits and can use tricks this model can't.
    - So showing the permanent is hard for algebraic circuits says nothing directly about ordinary computers.
    - The known link goes the other way: algebraic VP = VNP (over suitable number systems) would imply a version of P = NP (Peter Bürgisser, 2000). So VP ≠ VNP is the expected, easier statement.
    - Experts have long treated it as a "warm-up" for P vs NP.

## B. The 2026 news

### Anthropic's VP ≠ VNP proof (checked on GitHub)
- **Where:** a folder `vp-vnp` in Anthropic's public GitHub repository `anthropics/formal-math`. It holds a paper and a Lean 4 proof.
- **When:** Monday 23 November 2026.
    - The commit is dated 20:04 UTC.
    - The pull request was opened at 21:06 UTC and merged into the main branch at 21:43 UTC.
    - Anthropic's own automated checks (CI) passed on that merge.
- **The paper:** "VP ≠ VNP over every field", author "Claude (Anthropic)", 70 pages. The full proof is in its appendix.
- **What it claims:**
    - Any algebraic circuit for the permanent of an m × m grid needs more than m^(c·(log m)^(1/3)) gates, for some constant c > 0 and all large m. Written another way, that's 2^(Ω((log m)^(4/3))).
    - This holds over the real numbers and any arithmetic except characteristic 2.
    - For the Hamiltonian cycle polynomial, it holds in every kind of arithmetic.
    - So VP ≠ VNP over every field.
    - It also holds for circuits that only approximate (a stronger form).
- **How big the bound is:** it grows faster than any polynomial, so it's enough to separate VP from VNP. It is still far below the exponential cost of the best known algorithms. The paper itself says there's "plenty of room" to tighten it.
- **The README says:**
    - the result was discovered by an internal research Claude model;
    - both the paper and the Lean code were written by AI models;
    - no human mathematician has checked the proof;
    - it does not settle P vs NP.
- **Lean:** by my count, the `vp-vnp` folder has 324 Lean files and about 73,000 lines.
    - The only unproved placeholders ("sorry") are in Challenge.lean, which by design states the theorems without proofs, for comparison.
    - The README warns that Lean checks the proofs, but no machine checks that the statement file says what is claimed. A human has to read that file.
- **Method (per Fortnow's and Aaronson's blogs):** a "compression" step followed by diagonalization, which Aaronson called "the oldest trick in the book". Fortnow says it uses essentially no algebraic geometry.
- **Official announcement:** I found no Anthropic blog post about it. The release is the GitHub folder. (Unclear, not a firm fact.)

### OpenAI's VP ≠ VNP proof, a few hours later (checked on GitHub)
- **Where:** in OpenAI's public repository `openai/math`, a folder "VP-and-VNP-are-different-November-23-2026".
- **When:** commit dated 01:14 UTC on 24 November, which was the evening of 23 November in US time. That's about 3.5 hours after Anthropic's merge, or about 5 hours after Anthropic's commit time. Secondary sources say "about 4" or "about 5" hours; say "a few hours later".
- **The paper:** "VP and VNP are different", author "OpenAI", 30 pages.
    - Its bound is exp(Ω((log n)^(5/4))), for border (approximate) circuits, over every field. It transfers to the permanent outside characteristic 2.
    - This bound is a bit weaker than Anthropic's 4/3.
- **The 6 November claim (confirmed as OpenAI's own claim):** OpenAI's changelog says the result "was obtained on November 6, 2026". That is OpenAI's word: GitHub timestamps can't confirm when the model found it.
- **Lean:** OpenAI's README links a Lean proof of the exact VP ≠ VNP separation.
    - By my count, that commit added about 3,100 Lean files and about 440,000 lines in its VP/VNP folder.
    - I did not check which parts of the paper the Lean covers.
- **The next day (24 November),** OpenAI added two papers it says subsume this one. They claim a stronger bound for Hamiltonian cycle and the permanent, exp(c·(log N)²/(log log N)²), plus separations of a whole ladder of algebraic classes.
    - OpenAI's own scope notes say the stronger quantitative bound is not yet in Lean.
- **Who made it:** the repository says its results come from "an unnamed internal OpenAI model".

### Has any human checked either proof?
- **Anthropic:** its README says no human mathematician has checked it.
- **OpenAI:** I found no statement that a human expert has checked its proof.
- **Lance Fortnow** (blog, 24 November) calls Anthropic's proof "Lean-verified" and the year's most important complexity result. He doesn't say he checked it.
- **Scott Aaronson** (blog, 24 November) says both come with Lean certificates, and he assumes they're correct. He doesn't report a human check. He invites experts to report any real technical issue.
- **Secondary news sites** (late November) say neither proof has been independently reviewed or peer-reviewed. That matches the above.
- **Safe wording:** "checked by computer (Lean); not yet checked by human experts, as of early December 2026."

### What the experts said
- **Fortnow:**
    - VP ≠ VNP doesn't give a technique for the full power of ordinary computation.
    - P vs NP remains "far out of reach for man or machine".
    - He also wrote about Anthropic's proof only. OpenAI's appears in Gasarch's later post on the same blog (29 November).
- **Aaronson:**
    - He calls VP vs VNP the algebraic analogue of P vs NP, considered a "warmup" since the late 1970s.
    - His personal confidence that P ≠ NP had dropped from 97% to 95% after the ETH news below. After the VP ≠ VNP proofs it went back up to 96%.
    - He openly wonders whether a P ≠ NP proof could follow soon. That's speculation, not news.

### Related October 2026 news: the Exponential Time Hypothesis (ETH)
- **ETH (Russell Impagliazzo and Ramamohan Paturi, 1999-2001):** the belief that 3-SAT can't be solved much faster than 2^(cn) for n variables.
- **OpenAI (26 October 2026):** posted "The Exponential Time Hypothesis is False", with Lean.
    - OpenAI says the proof was found on 16 October and put into Lean on 17 October.
    - A working group led by Russell Impagliazzo, Ramamohan Paturi and Ryan Williams will examine it.
- **Anthropic (repository commit dated 27 October UTC):** posted "A 2^o(n) Time Algorithm for 3-SAT", by Claude, also with Lean.
    - It counts the solutions of 3-SAT in time 2^(O(n log log n / √log n)).
    - Its README says the result is purely asymptotic and says nothing about solving formulas in practice.
- **What it does NOT mean:**
    - It's still more than polynomial time, so it isn't P = NP.
    - Fortnow notes it is about k-SAT specifically, and gives nothing new for problems like subset sum or the travelling salesman.
- **Status:** I found no published verdict from the working group (UNCONFIRMED either way).

### The viral "P = NP" claim (unsupported)
- **The post:** an X account "Justin Perry - Perry Lab" (@JustinPerryPhD) posted a claim that his team had proven P = NP, with an "AI-assisted 45,000 page proof" to come.
    - The post ID decodes to 25 November 2026, 16:28 UTC.
    - The text comes from search-engine copies: X itself refused to load for me.
- **No proof has been released** that I could find.
- **UNCONFIRMED:** one secondary source says he later called it a joke (27 November). I couldn't verify that.
- **Leave out who he is:** search results mix him up with an unrelated person of the same name, so don't describe his background.
- **Neither Anthropic nor OpenAI has claimed a proof of P vs NP.**

### Status today (2 December 2026)
- Clay still labels P vs NP "Unsolved".
- VP ≠ VNP is claimed by two AI labs, with computer-checked (Lean) proofs. It's not yet checked by human experts or peer-reviewed.

## Quotes (exact, short)
- **Anthropic's README:** "This does not settle P vs NP." Also: "no human mathematician has checked the proof."
- **OpenAI's changelog:** "This result was obtained on November 6, 2026."
- **Lance Fortnow:** "the most important computational complexity result of the year". Also: "settling the P v NP question remains far out of reach for man or machine."
- **Scott Aaronson,** on his confidence that P ≠ NP: "I'm now back up to 96%."

## What is NOT true / must not be said
- NOT "AI solved P vs NP" or "P vs NP is solved". It is open (Clay: "Unsolved").
- NOT "VP ≠ VNP proves P ≠ NP" or "is half of P vs NP". It's a separate, algebraic question, widely seen as easier.
- NOT "the VP ≠ VNP proofs have been verified by mathematicians" or "peer-reviewed". Say: checked by computer in Lean, not yet by human experts.
- NOT "Lean proves the claim is the right one". Lean checks the proof of the statement as written. Whether the written statement matches the intended maths is a human check (Anthropic's README says so).
- NOT "OpenAI proved it first" as a fact. Anthropic posted first. OpenAI *says* its model had it on 6 November; that is OpenAI's own unverified claim.
- NOT "the bound is exponential". It's superpolynomial ("more than any polynomial") but far less than exponential.
- NOT "the permanent result holds over every field". For the permanent it's every field except characteristic 2. The every-field claim is via the Hamiltonian cycle polynomial.
- NOT "P = NP would instantly break all encryption". And NOT "P ≠ NP would make encryption provably safe": factoring isn't known to be NP-complete, and crypto needs more than P ≠ NP.
- NOT "factoring is NP-complete".
- NOT "the ETH refutation means P = NP" or "SAT is now easy in practice". It's still more than polynomial, and purely asymptotic.
- NOT "someone proved P = NP in 45,000 pages". No proof was released.
- Don't mix in the separate late-November news on lattice cryptography. Anthropic's `lattices` folder describes "galactic" (impractical) quasi-polynomial QUANTUM algorithms for certain lattice problems. That's not P vs NP, and its practical impact is disputed.
- No exact quotes beyond those listed above. No made-up reactions.

## Sources
- Clay Mathematics Institute, P vs NP (status "Unsolved"): https://www.claymath.org/millennium/p-vs-np/
- Clay Mathematics Institute, Millennium Problems (24 May 2000, $1M each, one solved): https://www.claymath.org/millennium-problems/
- Anthropic, formal-math repository, vp-vnp README: https://github.com/anthropics/formal-math/blob/main/vp-vnp/README.md
- Anthropic, paper "VP ≠ VNP over every field" (70 pp.): https://github.com/anthropics/formal-math/blob/main/vp-vnp/paper.pdf
- Anthropic, Lean statement file: https://github.com/anthropics/formal-math/blob/main/vp-vnp/Statement.lean
- Anthropic, pull request #51 (opened/merged 23 Nov 2026): https://github.com/anthropics/formal-math/pull/51
- Anthropic, ETH / 3-SAT README: https://github.com/anthropics/formal-math/blob/main/eth/README.md
- Anthropic, formal-math root README (project list, incl. lattices): https://github.com/anthropics/formal-math
- OpenAI, "VP and VNP are different" README and paper (30 pp.): https://github.com/openai/math/tree/main/preprints/VP-and-VNP-are-different-November-23-2026
- OpenAI, changelog with the 6 November date: https://github.com/openai/math/blob/main/history.md
- OpenAI, formalization scope notes for the 24 November papers: https://github.com/openai/math/blob/main/lean/docs/379.md
- OpenAI, ETH announcement and working group (26 Oct 2026): https://openai.com/index/building-scientific-understanding-with-academic-communities/
- Lance Fortnow, "VP ≠ VNP" (24 Nov 2026): https://blog.computationalcomplexity.org/2026/11/vp-vnp.html
- Lance Fortnow, "The Exponential Time Refutation" (28 Oct 2026): https://blog.computationalcomplexity.org/2026/10/the-exponential-time-refutation.html
- Bill Gasarch, "Reflections on the lower bound on Matrix Mult" (29 Nov 2026): https://blog.computationalcomplexity.org/2026/11/reflections-on-lower-bound-on-matrix.html
- Scott Aaronson, "I've been drinking wine in my kitchen" (24 Nov 2026): https://scottaaronson.blog/?p=10362
- Justin Perry's post on X (not loadable; text from search results): https://x.com/JustinPerryPhD/status/2125627711049625845
- Gasarch, "The Third P =? NP Poll", SIGACT News, March 2019: https://www.cs.umd.edu/users/gasarch/papers/poll3.pdf
- Wikipedia, "P versus NP problem" (history, barriers, examples): https://en.wikipedia.org/wiki/P_versus_NP_problem
- Gödel's 1956 letter (transcription and translation): https://www.cs.cmu.edu/~cdm/resources/GoedelvonNeumann.pdf
- Cook (1971): https://doi.org/10.1145/800157.805047
- Karp (1972): https://doi.org/10.1007/978-1-4684-2001-2_9
- Valiant, "Completeness classes in algebra" (1979): https://doi.org/10.1145/800135.804419
- Valiant, permanent is #P-complete (1979): https://doi.org/10.1016/0304-3975(79)90044-6
- Baker, Gill, Solovay (1975): https://doi.org/10.1137/0204037
- Razborov, Rudich, natural proofs (journal version 1997): https://doi.org/10.1006/jcss.1997.1494
- Aaronson, Wigderson, algebrization (2008; journal 2009): https://doi.org/10.1145/1490270.1490272
- Aaronson's P vs NP survey (section 6.5 on VP vs VNP): https://www.scottaaronson.com/papers/pnp.pdf
- Secondary, used only to cross-check timing and review status: https://officechai.com/ai/openai-vp-vnp-proof-hours-after-anthropic-claude/ and https://www.nacionale.com/en/articles/has-ai-vp-vnp-proof-been-checked-verified-anthropic-openai-what-happens-next
