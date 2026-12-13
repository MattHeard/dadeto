# Autonomous releases and risk learning

**Status:** Design proposal. This note does not change the current release process or quality gates.

## Goal

Dadeto should improve and release itself without routine human approval. Users learn what shipped and can give feedback after trying it. System failures and subjective feedback need different responses: a regression against an objective invariant may call for immediate containment or rollback; a confusing interaction is evidence about what to improve next. The system should optimize for useful changes delivered, not commits shipped or checks passed.

## Make assumptions and risks explicit

A bounded loop can proceed under an assumption when waiting would cost more than a reversible experiment. Record the prediction before acting: what is believed, what supports it, what could disconfirm it, what would be affected if it is wrong, how quickly failure would become visible, and whether recovery can undo the harm. Prefer a short record tied to a real decision over a risk report for every change.

Update beliefs as evidence arrives, including when observations agree with the prediction. A result matters in proportion to how much better it fits one explanation than an alternative. A quiet rollout is weak evidence against a failure the telemetry would rarely detect. Distinguish observed success, observed failure, and outcomes that are still unknown. Avoid counting repeated or correlated checks as independent evidence.

## Choose a step and a time budget

Compare shipping, running a check, narrowing exposure, deferring, and doing nothing. Account for expected benefit, likely harm and its reach, reversibility, the cost of delay, and what the next step can teach. Use the cheapest reliable decision process that fits the risk: spend more time when the next check could change the choice enough to justify waiting. If the uncertainty cannot be resolved economically, shrink the change or its exposure, postpone it, or stop that line of work. Track when extra analysis changed a decision and when it only delayed it.

For example, a small reversible UI change can ship in a bounded rollout with a clear rollback trigger and a way to gather feedback. A data migration can be exercised on synthetic data or an isolated copy, with preservation and recovery verified before live use. Rollback cannot undo a disclosure, so data isolation and permission boundaries should be enforced before release. Resource limits should also be enforced independently of the agent's estimate. A high estimated benefit cannot override those limits for the current task.

## Learn on two clocks

The fast loop proposes a change, states its assumptions, checks the relevant risks, acts within current limits, observes outcomes, and uses the evidence to choose the next step. A release notification should say what changed and how to give feedback; it is not an approval request.

The slower loop applies the same reasoning to the decision policy itself, including how much time to spend deciding. A policy change can affect many future releases and introduce correlated failures. Version each proposal, record its predicted benefits and failure modes, and compare it with the current policy in shadow mode. For example, record what a candidate would have shipped earlier and what the checks it would have skipped actually caught. Keep observations long enough for relevant failures to surface. Shadow results do not prove safety for outcomes they cannot observe.

A promotion delay should buy evidence, not just elapsed time. Start with a minimum observation window and predefined evidence, exposure, and rollback criteria. Use limited trials where shadow evidence is insufficient and the trial is reversible. Keep decision history and promotion and rollback rules outside the candidate policy so it cannot discard contrary evidence or promote itself. Revisions to the promotion process require their own slower, separately evaluated experiment under existing safeguards; a blocked release is not a reason to relax them.

## First experiment

Start in shadow mode on one class of reversible UI changes without relaxing any existing gate. For each change, compare the current path with the cheapest checks the candidate would choose, and record decision time, time to feedback, disagreements, and known misses. Sample unchanged decisions as well so the review is not limited to surprises. After a predefined window, assess both benefit and evidence quality before considering a narrowly scoped, reversible trial.

Related: [Iterative Loop Manifesto](manifesto.md) and [Wiggum Playbook](wiggum-playbook.md).
