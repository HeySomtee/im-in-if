import { useEffect, useRef, useState } from "react";
import type { AiRun, CounterSuggestion } from "../ai/service";
import type { Negotiation } from "../server/negotiation";
import type { Terms } from "../matching/model";
import { roomSpellingInTitle } from "../matching/item-names";
import { Action, GlassPanel, Lots, amount } from "../design/system";
import { Composer, draftFromTerms } from "./Composer";
import { OfferCkbTerms } from "./OfferCkbTerms";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  api,
  fitUrl,
  needsInvitation,
  readDraft,
  useRemote,
  writeDraft,
} from "./navigation";
import "./assistance.css";
import "./offer-language.css";

type OpeningPage = ReturnType<Negotiation["get"]>;
export const assistantUrl = (id: string) =>
  `#openings/${encodeURIComponent(id)}/assistant`;
type Pending = { fingerprint: string; requestId: string };
function useAssistance(key: string) {
  const saved = useRef(
    readDraft<{ id: string; pending: Pending | null }>(key, () => ({
      id: "",
      pending: null,
    })),
  );
  const [id, setId] = useState(saved.current.id),
    [posting, setPosting] = useState(false),
    [error, setError] = useState("");
  const [accepted, setAccepted] = useState<AiRun | null>(null);
  const remote = useRemote<AiRun>(
    id ? `ai/run?id=${encodeURIComponent(id)}` : null,
    id ? 2000 : 0,
  );
  const run = remote.data ?? (accepted?.id === id ? accepted : null);
  const busy =
    posting ||
    run?.state === "running" ||
    Boolean(id && !run && remote.loading);
  async function start(kind: AiRun["kind"], input: Record<string, unknown>) {
    if (busy) return;
    setPosting(true);
    setError("");
    const fingerprint = JSON.stringify({ kind, input });
    if (saved.current.pending?.fingerprint !== fingerprint)
      saved.current.pending = { fingerprint, requestId: crypto.randomUUID() };
    writeDraft(key, saved.current);
    try {
      const run = await api<AiRun>(`ai/${kind}`, {
        ...input,
        requestId: saved.current.pending.requestId,
      });
      saved.current = { id: run.id, pending: null };
      writeDraft(key, saved.current);
      setAccepted(run);
      setId(run.id);
      remote.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPosting(false);
    }
  }
  return {
    run,
    busy,
    start,
    error: error || remote.error,
    refresh: () => {
      if (error && saved.current.pending) {
        const pending = JSON.parse(saved.current.pending.fingerprint) as {
          kind: AiRun["kind"];
          input: Record<string, unknown>;
        };
        void start(pending.kind, pending.input);
      } else {
        setError("");
        remote.refresh();
      }
    },
  };
}
function PrivacyNote() {
  return (
    <p className="assist-disclosure">
      AI uses OpenAI or Claude to process your request and the relevant offer
      terms. Keep private details out. It cannot publish, approve or pay.
    </p>
  );
}
function RunEvidence({ run }: { run: AiRun | null }) {
  if (!run) return null;
  return (
    <section className="assist-evidence" aria-label="Assistant activity">
      <div className="assist-section-title">
        <h2>What was checked</h2>
        <span role="status">
          {run.state === "running"
            ? "Working…"
            : run.state === "error"
              ? "Stopped"
              : "Checked"}
        </span>
      </div>
      <ol>
        {run.steps.map((step, index) => (
          <li key={index}>
            <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h3>{step.action}</h3>
              <p>{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      {run.models.length > 0 && (
        <details>
          <summary>Model provenance</summary>
          <ul>
            {run.models.map((receipt, index) => (
              <li key={index}>
                {receipt.provider} · {receipt.model}
                {receipt.fallback ? " · fallback" : ""}
                <br />
                {receipt.inputTokens.toLocaleString()} input /{" "}
                {receipt.outputTokens.toLocaleString()} output tokens
              </li>
            ))}
          </ul>
        </details>
      )}
      {run.state === "error" && <ErrorNotice message={run.error} />}
    </section>
  );
}
function TermsPreview({ terms }: { terms: Terms }) {
  return (
    <dl className="journey-mini-terms">
      <div>
        <dt>Gives up to</dt>
        <dd>
          <Lots items={terms.give} />
          <OfferCkbTerms side="give" lots={terms.give} breakdown />
        </dd>
      </div>
      <div>
        <dt>Needs at least</dt>
        <dd>
          <Lots items={terms.need} />
          <OfferCkbTerms side="need" lots={terms.need} breakdown />
        </dd>
      </div>
    </dl>
  );
}
type AssistedComposerProps = Parameters<typeof Composer>[0] & {
  assistantOpen: boolean;
  closeAssistant: () => void;
};
export function AssistedComposer({ assistantOpen, closeAssistant, ...props }: AssistedComposerProps) {
  const key = `im-in-if.ai-draft.${props.room}`,
    assistant = useAssistance(key);
  const [prompt, setPrompt] = useState(() =>
    readDraft(`${key}.text`, () => ""),
  );
  const [revision, setRevision] = useState(0),
    [notice, setNotice] = useState("");
  const promptField = useRef<HTMLTextAreaElement>(null);
  const status = useRemote<{ configured: boolean }>("ai/status");
  const result =
    assistant.run?.result?.kind === "draft" ? assistant.run.result : null;
  const [kept, setKept] = useState<{run: string; originals: string[]}>({run: "", originals: []});
  const corrections = result?.corrections ?? [];
  const originalNames = kept.run === assistant.run?.id ? kept.originals : [];
  const active = corrections.filter(c => !originalNames.includes(c.original));
  const preview = result?.draft ? { ...result.draft, give: result.draft.give.map(l => ({...l})), need: result.draft.need.map(l => ({...l})) } : null;
  if (preview) for (const correction of active) {
    preview[correction.side][correction.index].resource = correction.suggested;
    preview.name = roomSpellingInTitle(preview.name,correction.original,correction.suggested);
  }
  useEffect(() => writeDraft(`${key}.text`, prompt), [key, prompt]);
  useEffect(() => {
    if (assistantOpen) promptField.current?.focus({ preventScroll: true });
  }, [assistantOpen]);
  return (
    <>
      {notice && (
        <p className="live-notice" role="status">
          {notice}
        </p>
      )}
      <section className="assist-draft" id="offer-draft-assistant" aria-label="AI offer draft" hidden={!assistantOpen}
        onKeyDown={event => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); closeAssistant(); }
        }}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void assistant.start("draft", { prompt, ...(props.room ? {room:props.room} : {}) });
            }}
          >
            <label htmlFor="draft-request">
              What can you give, and what do you need?
            </label>
            <textarea
              id="draft-request"
              ref={promptField}
              rows={3}
              required
              maxLength={1500}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="I can give … if I receive …"
            />
            <p className="assist-disclosure">
              Describe it in your language. Review item names and quantities before posting.
            </p>
            <PrivacyNote />
            <Action
              primary
              type="submit"
              disabled={assistant.busy || status.data?.configured === false}
            >
              {assistant.busy ? "Preparing conditions…" : "Generate draft"}
            </Action>
            {status.data?.configured === false && (
              <p className="assist-disclosure">
                AI is unavailable on this server. You can enter your terms in the form.
              </p>
            )}
          </form>
          {assistant.error && (
            <ErrorNotice message={assistant.error} retry={assistant.refresh} />
          )}
          {result && (
            <section
              className="assist-draft-result"
              aria-label="AI draft result"
            >
              {preview ? (
                <>
                  <h2>{preview.name}</h2>
                  <TermsPreview terms={preview} />
                  {corrections.map(c => {
                    const original = originalNames.includes(c.original);
                    return <div className="draft-room-correction" key={c.side + c.index}>
                      <span>{original ? "Using your spelling" : "Using this room’s item"} · <strong>{original ? c.original : c.suggested}</strong></span>
                      <button type="button" onClick={() => setKept({run: assistant.run!.id, originals:original ? originalNames.filter(n => n !== c.original) : [...originalNames,c.original]})}>
                        Use “{original ? c.suggested : c.original}” instead
                      </button>
                    </div>;
                  })}
                  <p className="assist-disclosure">
                    Review these extracted conditions. Using them replaces the
                    current form; nothing is published.
                  </p>
                  <Action
                    onClick={() => {
                      const editable = draftFromTerms(preview);
                      for (const c of active)
                        Object.assign(editable[c.side][c.index], {resource:c.original, matchedName:c.suggested});
                      writeDraft(
                        props.draftKey ?? `im-in-if.if-draft.${props.room}`,
                        {...editable, catalogueRoom:props.room, followRoomSpelling:preview.name!==result.draft?.name},
                      );
                      setRevision((n) => n + 1);
                      setNotice(
                        "AI conditions copied into the form. Check each field before publishing.",
                      );
                      closeAssistant();
                    }}
                  >
                    Use these conditions
                  </Action>
                </>
              ) : (
                <>
                  <h2>A little more detail.</h2>
                  <ul>
                    {result.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                  <p>Update your description, then draft again.</p>
                </>
              )}
            </section>
          )}
          <RunEvidence run={assistant.run} />
      </section>
      <Composer key={revision} {...props} languageHelp={!!status.data?.configured && !needsInvitation()} />
    </>
  );
}
function Suggestion({
  item,
  href,
  disabled,
}: {
  item: CounterSuggestion;
  href: string;
  disabled: boolean;
}) {
  return (
    <article className="assist-candidate">
      <div className="assist-section-title">
        <span className="assist-result-state">
          {item.formsFit ? "Would form a Fit" : "Narrows the gap"}
        </span>
        <span>Owner must confirm</span>
      </div>
      <h3>{item.name}</h3>
      <dl className="assist-changes">
        {item.increases.map((change) => (
          <div key={change.resource}>
            <dt>
              {change.resource === "ckb shannon"
                ? "CKB available"
                : change.resource}
            </dt>
            <dd>
              <span>
                {amount({
                  resource: change.resource,
                  quantity: change.previous,
                })}
              </span>
              <span aria-hidden="true"> → </span>
              <strong>
                {amount({
                  resource: change.resource,
                  quantity: change.proposed,
                })}
              </strong>
            </dd>
          </div>
        ))}
      </dl>
      <p>
        Minimums and availability are unchanged. Increased capacity is a
        proposal, not verified inventory.
      </p>
      {item.gaps.length > 0 && (
        <div className="assist-gap">
          <span>Still needed</span>
          <Lots items={item.gaps} />
        </div>
      )}
      {disabled ? (
        <span className="assist-disclosure">
          Refresh the search before using this proposal.
        </span>
      ) : (
        <a className="ui-action" href={href}>
          Review counteroffer
        </a>
      )}
    </article>
  );
}
export function OpeningAssistant({ id }: { id: string }) {
  const remote = useRemote<OpeningPage>(
      `opening?id=${encodeURIComponent(id)}`,
      5000,
    ),
    opening = remote.data?.opening;
  const key = `im-in-if.ai-opening.${id}`,
    assistant = useAssistance(key);
  const [prompt, setPrompt] = useState(() =>
    readDraft(
      `${key}.text`,
      () =>
        "Find existing IFs that complete this Opening. Suggest counteroffers that preserve every minimum and time window.",
    ),
  );
  const status = useRemote<{ configured: boolean }>("ai/status");
  useEffect(() => writeDraft(`${key}.text`, prompt), [key, prompt]);
  const result =
    assistant.run?.result?.kind === "research" ? assistant.run.result : null;
  const stale =
    !!assistant.run?.stale ||
    !!opening?.stale ||
    opening?.state !== "open" ||
    !!(result && result.version !== opening?.version) ||
    !!remote.error;
  return (
    <AppShell openings>
      <main className="app-page assist-page">
        <a className="app-back" href={`#openings/${encodeURIComponent(id)}`}>
          Back to Opening
        </a>
        <div className="app-heading">
          <div>
            <h1>Find a way forward.</h1>
            <p>
              Search real IFs. Check the combinations. Keep everyone’s minimums.
            </p>
          </div>
          <span className="assist-label">AI-assisted negotiation</span>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}
        {!opening && !remote.error && <p role="status">Loading the Opening…</p>}
        {opening && (
          <div className="assist-layout">
            <section className="assist-work">
              <form
                className="assist-request"
                onSubmit={(e) => {
                  e.preventDefault();
                  void assistant.start("research", {
                    prompt,
                    opening: id,
                    version: opening.version,
                  });
                }}
              >
                <label htmlFor="research-request">
                  What would help this exchange?
                </label>
                <textarea
                  id="research-request"
                  required
                  maxLength={1500}
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <PrivacyNote />
                <Action
                  primary
                  type="submit"
                  disabled={
                    assistant.busy ||
                    opening.stale ||
                    opening.state !== "open" ||
                    !!remote.error ||
                    status.data?.configured === false
                  }
                >
                  {assistant.busy
                    ? "Searching & checking…"
                    : result
                      ? "Run a fresh search"
                      : "Find a way"}
                </Action>
                {status.data?.configured === false && (
                  <p className="assist-disclosure">
                    AI is unavailable on this server. You can still search and
                    negotiate manually.
                  </p>
                )}
              </form>
              {assistant.error && (
                <ErrorNotice
                  message={assistant.error}
                  retry={assistant.refresh}
                />
              )}
              {result && (
                <section
                  className="assist-results"
                  aria-label="Verified assistant results"
                >
                  <div className="assist-section-title">
                    <h2>
                      {result.fits.length}{" "}
                      {result.fits.length === 1 ? "Fit" : "Fits"} ·{" "}
                      {result.counteroffers.length}{" "}
                      {result.counteroffers.length === 1
                        ? "counteroffer"
                        : "counteroffers"}
                    </h2>
                    <span>Revision {result.version}</span>
                  </div>
                  {stale && (
                    <p className="live-error" role="alert">
                      This Opening changed. Run a fresh search before using
                      these results.
                    </p>
                  )}
                  <p className="assist-summary">
                    <span>Verified search result</span>
                    {result.summary}
                  </p>
                  {result.fits.map((candidate, index) => (
                    <article
                      className="assist-candidate"
                      key={candidate.fit.id}
                    >
                      <div className="assist-section-title">
                        <span className="assist-result-state">
                          Passed the matcher
                        </span>
                        <span>{candidate.members.length} participants</span>
                      </div>
                      <h3>
                        {candidate.members
                          .map((member) => member.name)
                          .join(" + ")}
                      </h3>
                      <p>
                        Every condition is satisfied by these offers. Each
                        participant still needs to approve the same terms.
                      </p>
                      {stale ? (
                        <span className="assist-disclosure">
                          Refresh to review this result.
                        </span>
                      ) : (
                        <a
                          className="ui-action ui-primary"
                          href={fitUrl(candidate.room, candidate.fit.id)}
                        >
                          Review Fit {result.fits.length > 1 ? index + 1 : ""}
                        </a>
                      )}
                    </article>
                  ))}
                  {result.counteroffers.map((item, index) => (
                    <Suggestion
                      key={`${item.target}:${index}`}
                      item={item}
                      disabled={stale}
                      href={`#openings/${encodeURIComponent(id)}/counter/${encodeURIComponent(item.target)}?suggestion=${encodeURIComponent(assistant.run!.id)}&index=${index}`}
                    />
                  ))}
                  {!result.fits.length && !result.counteroffers.length && (
                    <div className="app-empty">
                      <h3>No verified path this time.</h3>
                      <p>
                        Keep the Opening available for a new participant, or
                        adjust the search. No conditions were changed.
                      </p>
                      <a className="ui-action" href="#rooms">
                        Search rooms
                      </a>
                    </div>
                  )}
                  {result.truncated && (
                    <p className="assist-disclosure">
                      This search checked a bounded set of offers. More
                      combinations may exist.
                    </p>
                  )}
                </section>
              )}
            </section>
            <aside className="assist-aside">
              <GlassPanel label="Conditions protected">
                <div className="assist-context">
                  <span className="assist-label">
                    The Opening · revision {opening.version}
                  </span>
                  <h2>{opening.title}</h2>
                  <div className="assist-gap">
                    <span>Still needed</span>
                    {opening.gaps.length ? (
                      <Lots items={opening.gaps} />
                    ) : (
                      <strong>
                        {opening.fit
                          ? "All conditions fit"
                          : "Compatible participants"}
                      </strong>
                    )}
                  </div>
                  <p>
                    Proposed counteroffers keep every minimum and availability
                    window. Changing a give limit needs its owner’s acceptance.
                  </p>
                  <a
                    className="app-back"
                    href={`#openings/${encodeURIComponent(id)}`}
                  >
                    Review original conditions
                  </a>
                </div>
              </GlassPanel>
              <RunEvidence run={assistant.run} />
            </aside>
          </div>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
