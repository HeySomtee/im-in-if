# How Thinh Dinh builds hackathon interfaces

For Somto, building **I’m In If**. Research snapshot, 8 December 2026.

Start with **ClashX for the opening, Rulebook for the board, and Zest for an actual AI design prompt**. Thinh’s portfolio identifies ClashX as the Pacifica grand prize and trading-track winner. The public source lets you trace specific visual decisions from an agent instruction to working code. [Thinh’s portfolio](https://dinhphucthinh.vercel.app/) · [ClashX agent instructions](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/AGENTS.md)

## The design kit he used

ClashX tells its agent to load **frontend-design** for UI work. That skill belongs to Paul Bakaus’s **Impeccable**. I compared the historical upstream export against the first ClashX skill commit. All 18 skills and all seven reference files matched byte for byte. At the later revision reviewed here, 24 of 25 files still match. The changed file adds three writing rules. In practice, write for the person using the screen, cut captions that explain obvious actions, and remove text that repeats the label beside it. [Original skills commit](https://github.com/zaikaman/ClashX/tree/7f1df944e0aa6687cf8ecb47f4e14f7a932f079b/.agents/skills) · [Revised frontend-design](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/.agents/skills/frontend-design/SKILL.md) · [Upstream Impeccable](https://github.com/pbakaus/impeccable)

The ZIP contains that original kit and the complete **153-file Impeccable v4.1.1** from DreamPulse. For your existing board, I’d start with the newer kit and a screenshot. Copy its hidden `.agents/skills/impeccable/` folder into the same path in your repo and keep its notices. Copy `your-project/IF-UI-BRIEF.md` into your design docs, then merge the short note in `your-project/AGENTS.merge.md` into your existing instructions. The IF brief is original material written for your product. Full setup for either version is in `skills/README.md`. [DreamPulse’s actual skill](https://github.com/zaikaman/DreamPulse/tree/30c2884df1374fad0201b82f083c45bcf58a3692/.agents/skills/impeccable)

## Six things you can take from the source

| What you want | What the source shows | What I’d borrow for I’m In If |
| --- | --- | --- |
| A cinematic entrance | ClashX loads a Unicorn Studio scene on the landing page. The launch transition separately uses Framer Motion to close two shutters, reveal the mark and change routes under cover. [Landing](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/apps/web/src/app/page.tsx#L410-L445) · [Transition](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/apps/web/src/components/providers/transition-provider.tsx#L22-L65) | Make the letters meet, catch one blue-white glint, then settle into the real header position. Give that same sequence a Replay button so you can compare logos. |
| A board that feels architectural | ClashX uses React Flow for its custom ports, nodes and camera. Rulebook tests dragging and tap-to-place on a 390px phone. [ClashX graph](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/apps/web/src/components/builder/builder-graph-studio.tsx#L3103-L3127) · [Rulebook mobile test](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/frontend/e2e/workflow-canvas-v2.spec.ts) | Keep IFs connected as people drag the cards. Let a phone user tap two possible Fits to compare terms. Moving a card should never commit an offer. |
| Taste that survives multiple agents | Rulebook gives its agents shared UI primitives and runs a design check. ChronicleAI puts motion timing and reduced-motion handling in one file. [Rulebook instructions](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/AGENTS.md) · [Design check](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/scripts/design-check.mjs) · [Motion file](https://github.com/zaikaman/ChronicleAI/blob/e26d069f9b7cd4dfcc7228bb6a643fd2539289c2/apps/web/src/lib/motion.tsx) | Define glass once on the bottom dock. Give its expanded and Home-only states the same material, type and focus treatment. Let the charcoal board stay quiet. |
| A cinematic that runs locally | Rulebook’s landing component plays a local WebM or MP4, uses a still poster, and pauses when out of view. [Video component](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/frontend/src/components/landing/unicorn-scene.tsx) | If you author a rich background, ship a short local loop. Keep the interactive logo reveal independent so it can replay on demand. |
| An actual frontend prompt | Zest exposes the instructions its product sends a website-generating agent. It asks the agent to identify its audience, choose a visual direction and decide what a viewer should remember. [Zest’s prompt](https://github.com/zaikaman/Zest/blob/94eda08185846e5595b9914c34a9285314bf8715/src/prompts/hackathonFrontend.ts) | Give your designer one memorable event to compose around. An ordinary person adds the last three seats and suddenly an eight-seat booking becomes possible. |
| A demo you can direct frame by frame | The ClashX script breaks the opening into short shots, with action, narration, and first/last-frame prompts. VibeLaunchAI’s own video feature times kinetic type with Remotion. [Storyboard](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/DEMO_SCRIPT.md#L10-L55) · [Kinetic type](https://github.com/zaikaman/VibeLaunchAI/blob/b8dab316500577939c8dc12ac4fd2c82bf0f1cee/client/src/remotion/components/KineticText.tsx) | Put **IF** dead center on the syllable “if”. Cut straight to one actual offer. Let the viewer watch the final IF complete a Fit before introducing another term. |

## Give Codex one screen to fix

> Use $impeccable critique on this screenshot and read our IF UI brief. A group has five of eight seats. Someone can offer the last three, and there’s a second compatible Fit to compare. What does my eye land on first? Can I tell what changes if I choose the other Fit? Pick the one visual change that would make this click. Show me the same screen before and after at laptop and phone widths.

## Find the rest

Open `catalog/browse.html` locally for a searchable index. `PROJECTS.md` gives one reason to open each of the **30** event-linked repositories. The survey screened **102** public repo listings. That count includes two disabled repositories. The 30 include competition builds, bounties and proposals, with the evidence shown beside each. The file index covers those 30 and 15 additional references. Copies across providers and projects appear separately.

| Inside the ZIP | Use |
| --- | --- |
| `skills/` | Two installable Impeccable snapshots, licenses, and provenance. |
| `worked-examples/` | Original design docs, agent instructions, components and tests from Rulebook, ClaimHero and DreamPulse, with licenses. |
| `more-project-docs/` | Twenty additional design, handoff and demo documents from six projects. DreamPulse pairs its storyboard with the actual narration text. |
| `workflow/` | The Spec Kit instructions behind ClashX’s planning, task breakdown and implementation workflow. |
| `catalog/skills.csv` and `catalog/ui-libraries.csv` | Every indexed SKILL.md entry point, plus the visual libraries with versions and evidence. The libraries table distinguishes declarations, code imports, observed implementations and the author’s credits. |
| `catalog/source-files.csv` and `catalog/repositories.csv` | File-by-file GitHub links, exact commits and Git blob IDs, plus the account-wide evidence register. |
| `your-project/` | The IF design brief and the paragraph to merge into your Codex instructions. |

For full local study of a particular repo, unzip the kit, open a terminal there and run one of the following with Python 3.9 or later. The downloader reads public files into `downloaded-references/` and verifies their Git hashes. On macOS or Linux use `python3` in place of `py`.

```powershell
py fetch_sources.py --repo ClashX --scope all
py fetch_sources.py --all-repos --scope skills
py fetch_sources.py --all-repos --scope all
```

ClashX’s README reserves rights to its project. The index links its app-specific source and storyboard at exact commits for study. Redistributable skill packs and licensed worked examples are included offline. Private prompts and the model that rendered the final ClashX video could not be verified from the public files. [ClashX README](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/README.md#license)
