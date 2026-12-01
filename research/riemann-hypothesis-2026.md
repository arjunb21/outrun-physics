# Fact sheet: the Riemann hypothesis and the November 2026 proof made with Claude

Gathered 2026-12-01 from the sources listed at the bottom. The explainer may use
ONLY these facts (plus the standard maths in part A). Where sources disagree,
the safer version is given, or the point is marked as unclear.

## A. The maths (standard textbook facts)

- **Primes:** whole numbers greater than 1 with no divisors except 1 and themselves (2, 3, 5, 7, 11, 13, ...). Euclid showed about 2,300 years ago that there are infinitely many.
- **How primes thin out:** the prime number theorem (proved in 1896 by Jacques Hadamard and Charles de la Vallée Poussin, independently) says the number of primes up to x is about x / ln(x). Near a million, about 1 number in 14 is prime.
- **The zeta function:** ζ(s) = 1 + 1/2^s + 1/3^s + 1/4^s + ...
    - Leonhard Euler (1737) showed it also equals a product over all the primes (the Euler product). That is the bridge between zeta and the primes.
    - Bernhard Riemann's 1859 paper, "On the Number of Primes Less Than a Given Magnitude" (about 8 pages), extended zeta to complex numbers s, connected its zeros to an exact formula for counting primes, and guessed where the zeros are.
- **Zeros:**
    - the "trivial" zeros are at -2, -4, -6, ...;
    - all the other ("non-trivial") zeros lie in the critical strip, where the real part of s is between 0 and 1;
    - the first one is at about 1/2 + 14.1347 i.
- **The Riemann hypothesis:** every non-trivial zero has real part exactly 1/2, so they all sit on one line, the critical line.
- **Why it matters:**
    - It is equivalent to the primes being spread as evenly as possible. The error in the prime-counting estimate stays about as small as the square root of x (Helge von Koch, 1901).
    - Many results in number theory were proved "assuming the Riemann hypothesis".
- **Evidence before 2026:** computers had checked that the first more than 10 trillion (10^13) non-trivial zeros all lie on the line. That is evidence, not a proof.
- **Fame:**
    - Hilbert's 8th problem (1900).
    - One of the seven Clay Millennium Prize Problems (2000), each with a 1 million US dollar prize.
    - One of those seven, the Poincaré conjecture, was solved in 2003.
- **The Generalized Riemann Hypothesis (GRH):** says the same for a wider family of functions like zeta, called L-functions. Dirichlet L-functions are the ones tied to primes in arithmetic progressions (primes of the form 4n+1, for example).

## B. The 2026 news

### The announcement
- **Friday 20 November 2026:** Levent Alpöge announced on his personal website that he had a proof. He is a mathematician with a number-theory background and has worked at Anthropic (the company that makes Claude) as a member of technical staff since 2024.
- **What he released:** a four-page note and the proof written in Lean, a programming language whose checker verifies every logical step.
- **His words:** "I believe I have, working with Claude, discovered a proof of the Riemann hypothesis".
- **The Lean code:** the first release was about 17 million lines (sources say "about 17 million" or "millions").
- **No full written proof:** he said a full written argument would be extremely long, so he released the Lean version first.

### How Claude was used
- He worked with an internal version of Claude, starting on 6 October 2026. The proof was finished in the early hours of 16 November 2026, about six weeks.
- In "tens" of cases, Claude took an insight from a simplified "toy" setting and carried it through to a full proof.
- **Not autonomous:** Claude did not work on its own. Alpöge guided it (as reported by the Wall Street Journal).
- **Not public:** the Claude version, the compute used and the prompts have not been published.
- **The August 2026 experiment, earlier:**
    - Anthropic let an unreleased research version of Claude attempt the hypothesis.
    - It explored 650 ideas across 60 agents and wrote 31 million tokens of output.
    - It did not prove it, but it improved a lower bound on the proportion of zeros known to be on the critical line.
    - Anthropic said then that it did not expect those techniques to prove the hypothesis.

### The mathematics of the proof (what sources say)
- **What it proves:** the Generalized Riemann Hypothesis for Dirichlet L-functions. The original Riemann hypothesis follows from it.
- **Core idea:** to transport methods from the Weil conjectures to the integers.
    - The Weil conjectures were proved in 1974.
    - They contain an analogue of the Riemann hypothesis for curves and varieties over finite fields.
- **Size of the readable version:** about 300,000 lines.
    - About 177,000 lines are a library of known results not yet in Mathlib, Lean's shared maths library. It covers class field theory, étale cohomology, p-adic Hodge theory, Shimura varieties, the prime number theorem for arithmetic progressions and more.
    - About 122,000 lines are the new argument.
- **What mathematicians say about it:**
    - Terence Tao's preliminary review: it appears to use the full power of modern developments in the Langlands program and arithmetic geometry.
    - Filippo Nuccio: it "basically contains all number theory produced in the last 50 years".

### Checking it
- **21 November 2026:** the Lean FRO and the Mathlib Initiative announced they had verified the proof and had "full confidence" in it.
- **Andrew Sutherland (MIT)** checked the five headline theorems in Lean, and all five passed. The checks covered four things:
    1. the Lean statement is the correct Riemann hypothesis, using Mathlib's vetted definition;
    2. the code compiles, and volunteers repeated this many times;
    3. comparison tools confirm that nothing was redefined;
    4. the exported proof passes all known independent checkers.
- **Shorter versions:** on 25 November, Anthropic researcher Luke Sernau published a "readable" version (about 300,000 lines) and a "compact" version (about 76,000 lines, over 99% shorter than the first release). Sutherland confirmed both on 26 November.
- **Still open:**
    - No complete human-readable proof has been published (as of December 2026).
    - Peer review hasn't been reported.
    - Understanding why the proof works could take "months or even years" (Youness Lamzouri).
    - A computer check confirms the logic; it doesn't explain the ideas to people.

### Reactions (short exact quotes)
- **Brian Conrey:** "It's a monumental moment in human history." Also: "I really did not see this coming at all", and "It looks like it's seriously complicated."
- **James Maynard:** "If this fully checks out, it is clearly a historic milestone in mathematics." Also: "I suspect that the proof will turn out to be correct".
- **Youness Lamzouri:** "I am just in awe," and "Mathematics is mainly about understanding why something is true,".
- **Alpöge himself, about the raw code:** "the Lean is full of garbage obviously, but compiles".

### A human proof too?
- Hours after the announcement, Stanford's Ravi Vakil said a postdoctoral researcher in his department had independently submitted a proof.
- No details were given, and it isn't confirmed.

### The prize
- The Clay Institute's rules: a solution must be published in a peer-reviewed journal and withstand two years of scrutiny.
- So the 1 million dollar prize isn't decided yet.

### Anthropic
- On 20 November, Anthropic had not published an official announcement about the news.

## Sources
- phys.org (AFP): https://phys.org/news/2026-11-anthropic-claude-math-greatest-riddle.html
- Wikipedia, "Alpöge's proof of the Riemann hypothesis": https://en.wikipedia.org/wiki/Alp%C3%B6ge's_proof_of_the_Riemann_hypothesis
- SiliconANGLE: https://siliconangle.com/2026/11/20/anthropic-researcher-claims-to-have-proven-riemann-hypothesis-using-claude/
- IBM Think: https://www.ibm.com/think/news/anthropic-claude-riemann-hypothesis-math-proof
- Nature: https://www.nature.com/articles/d41586-026-03812-7 (behind a login; not read)
