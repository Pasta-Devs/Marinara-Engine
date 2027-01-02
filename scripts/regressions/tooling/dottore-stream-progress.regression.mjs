import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const python = ["python3", "python"].find(
  (command) =>
    spawnSync(command, ["-c", "import sys; sys.exit(sys.version_info < (3, 9))"], { timeout: 5_000 }).status === 0,
);
assert.ok(python, "Dottore stream regressions require Python 3.9 or newer");
const reviewer =
  process.argv[2] ?? fileURLToPath(new URL("../../../.github/dottore-review/dottore_review.py", import.meta.url));
const proof = String.raw`
from __future__ import annotations
import contextlib, io, os, pathlib, subprocess, sys, tempfile, threading, time, types, unittest
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace as NS
from unittest.mock import patch

reviewer = types.ModuleType("dottore_stream_regression")
reviewer.__file__ = sys.argv[1]
sys.modules[reviewer.__name__] = reviewer
# Postponed annotations also let the stdlib-only proof run on macOS Python 3.9.
exec(compile(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"), sys.argv[1], "exec"), reviewer.__dict__)

def delta(**fields):
    return NS(delta=NS(**fields))

class StreamProgress(unittest.TestCase):
    def watch(self, schedule):
        clock = [0]
        timing = {}
        def events():
            for elapsed, event in schedule:
                clock[0] = elapsed
                yield event
        with patch.object(reviewer.time, "monotonic", lambda: clock[0]):
            events = list(reviewer.watched(events(), 0, timing, limit=600))
        return events, timing

    def test_meaningful_progress_continues_past_600_seconds(self):
        events = [
            delta(thinking="thought"),
            delta(text="text"),
            delta(partial_json='{"path":'),
            NS(choices=[NS(delta=NS(reasoning_content="thought"))]),
            NS(choices=[NS(delta=NS(content="text"))]),
            NS(choices=[NS(delta=NS(tool_calls=[NS(function=NS(arguments='{"path":'))]))]),
            NS(type="response.reasoning_summary_text.delta", delta="thought"),
            NS(type="response.output_text.delta", delta="text"),
            NS(type="response.function_call_arguments.delta", delta='{"path":'),
        ]
        for event in events:
            with self.subTest(event=event):
                received, timing = self.watch([(1, event), (599, event), (1197, event)])
                self.assertEqual(len(received), 3)
                self.assertEqual(timing["first_chunk"], 1)

    def test_pings_empty_blocks_and_metadata_do_not_refresh_progress(self):
        schedule = [
            (1, delta(thinking="x")),
            (300, NS(type="ping")),
            (400, delta(thinking="", text="", partial_json="")),
            (500, NS(choices=[NS(delta=NS(role="assistant"))])),
            (550, NS(usage=NS(output_tokens=1))),
            (602, NS(type="ping")),
        ]
        with self.assertRaisesRegex(TimeoutError, "no thinking, text or tool-input progress for 601s") as stopped:
            self.watch(schedule)
        self.assertIn("1 thinking, 0 text and 0 tool-input", str(stopped.exception))
        self.assertIn("last at 1s", str(stopped.exception))

    def test_a_late_content_event_cannot_erase_an_idle_timeout(self):
        with self.assertRaises(TimeoutError):
            self.watch([(1, delta(thinking="x")), (602, delta(thinking="late"))])

    def test_initial_ping_only_stream_still_times_out(self):
        with self.assertRaises(TimeoutError):
            self.watch([(0, NS(type="ping")), (601, NS(type="ping"))])

    def test_claude_requests_observable_summarized_thinking(self):
        captured = {}
        class MessageStream(list):
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def get_final_message(self):
                return NS(stop_reason="end_turn", content=[], usage=NS(
                    input_tokens=0, output_tokens=0, cache_read_input_tokens=0, cache_creation_input_tokens=0,
                ))
        def stream(**request):
            captured.update(request)
            return MessageStream([NS(type="message_start")])
        ctx = NS(clients={"large": NS(messages=NS(stream=stream))})
        settings = {"slot": "large", "model": "claude-opus-5-5", "effort": "xhigh", "max_tokens": 32000}
        modules = {
            "anthropic": NS(Timeout=lambda *args, **kwargs: None),
            "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError),
        }
        with patch.dict(sys.modules, modules):
            message, _ = reviewer.claude_reply(ctx, settings, [{"role": "user", "content": "Review."}], [], "auto", 600, reviewer.time.monotonic(), {}, "")
        self.assertEqual(captured["thinking"], {"type": "adaptive", "display": "summarized"})
        self.assertEqual(message.stop_reason, "end_turn")
        self.assertEqual(captured["output_config"], {"effort": "xhigh"})

    def test_an_empty_max_tokens_reply_is_resent_at_the_same_effort(self):
        submit = {"type": "function", "function": {"name": "submit", "description": "Submit.", "parameters": {"type": "object"}}}
        def usage(output):
            return NS(input_tokens=19248, output_tokens=output, cache_read_input_tokens=0, cache_creation_input_tokens=0)
        empty = NS(stop_reason="max_tokens", content=[], usage=usage(0))
        thought = {"type": "thinking", "thinking": "x" * 100, "signature": "s"}
        spent = NS(stop_reason="max_tokens", content=[NS(type="thinking", model_dump=lambda **kwargs: thought)], usage=usage(64000))
        done = NS(stop_reason="tool_use", content=[NS(type="tool_use", id="t", name="submit", input={"findings": []})], usage=usage(50))
        # 996 s is the finder's deadline (the review's less the checker's reserve) from its start in run 41931881745.
        def run(*replies, role="finder", tool=submit, keep=None, deadline=996, cost_limit=0, cache_key="", prompt="Review.", **limits):
            replies = list(replies)
            # Time passes in the waits and in a reply given as (seconds, reply), so each limit is met exactly.
            clock = [0]
            seen = NS(efforts=[], requests=[], waits=[], out=io.StringIO(), result=None, error=None)
            def sleep(wait):
                seen.waits.append(wait)
                clock[0] += wait
            class MessageStream(list):
                def __enter__(self): return self
                def __exit__(self, *args): return False
                def get_final_message(self):
                    seconds, reply = replies.pop(0) if isinstance(replies[0], tuple) else (0, replies.pop(0))
                    clock[0] += seconds
                    if isinstance(reply, Exception):
                        raise reply
                    return reply
            def stream(**request):
                seen.efforts.append(request["output_config"]["effort"])
                seen.requests.append(request)
                return MessageStream([NS(type="message_start")])
            settings = {"slot": "large", "model": "claude-sonnet-5-5", "api": "anthropic", "effort": "xhigh",
                        "max_tokens": 64000, "reads": 0, "chars": 0, "minutes": 10, **limits}
            seen.ctx = NS(clients={"large": NS(messages=NS(stream=stream))}, models={role: settings}, failures={},
                          lock=threading.Lock(), cost_limit=cost_limit, spent_usd=0.0, deadline=deadline,
                          stats={"roles": {role: defaultdict(int)}})
            seen.totals = seen.ctx.stats["roles"][role]
            modules = {"anthropic": NS(Timeout=lambda *args, **kwargs: None), "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError)}
            try:
                with patch.dict(sys.modules, modules), patch.object(reviewer.time, "monotonic", lambda: clock[0]), \
                        patch.object(reviewer.time, "sleep", sleep), patch.object(reviewer, "run_tool", lambda *args: "code"), \
                        contextlib.redirect_stdout(seen.out):
                    seen.result = reviewer.run_agent(seen.ctx, role, [{"role": "user", "content": prompt}], tool, cache_key=cache_key, keep=keep)
            except Exception as error:
                seen.error = error
            return seen
        # Each empty reply still billed its 19248 prompt tokens, so the cost limit and telemetry count every reply.
        one = reviewer.call_cost_usd("claude-sonnet-5-5", {"prompt_tokens": 19248})
        written = reviewer.call_cost_usd("claude-sonnet-5-5", {"completion_tokens": 50})
        # Sonnet 5.6 costs what Sonnet 5.5 does; a model without a row counts at the dearest rates instead.
        self.assertAlmostEqual(reviewer.call_cost_usd("claude-sonnet-5-6", {"prompt_tokens": 19248, "completion_tokens": 50}), one + written)
        self.assertEqual((reviewer.RETRY_DELAYS, reviewer.EMPTY_REPLY_DELAYS), ((15, 45), (15, 45, 90, 120)))
        # This request's spread lengthens the 15, 45, 90 and 120 s waits by up to a third, to these.
        waits = [19, 55, 117, 132]
        with self.subTest("an empty reply is resent after the transient-error wait, at the same effort"):
            seen = run(empty, done)
            self.assertEqual((seen.result, seen.efforts, seen.waits, seen.ctx.failures), ({"findings": []}, ["xhigh", "xhigh"], waits[:1], {"finder": 0}))
            self.assertIn("before Claude wrote anything", seen.out.getvalue())
            self.assertEqual((seen.totals["model_calls"], seen.totals["prompt_tokens"], seen.totals["completion_tokens"]), (2, 2 * 19248, 50))
            self.assertAlmostEqual(seen.ctx.spent_usd, 2 * one + written)
        with self.subTest("a reply that spent its cap thinking still goes down a level"):
            seen = run(spent, done)
            self.assertEqual((seen.result, seen.efforts, seen.waits), ({"findings": []}, ["xhigh", "high"], []))
            self.assertIn("output cap at effort xhigh; retrying at high", seen.out.getvalue())
        # Marinara-Agents #2906, run 49727447211 (#10876): Sonnet 5.5's finder thought to its 64,000-token cap for 524 s
        # at high and for 485 s at medium, with its deadline 1,244 s after it started. Claude 4.7 and later reject a
        # thinking budget, so every attempt keeps the cap and adaptive thinking, and only the effort steps down: one
        # level, then straight to low.
        with self.subTest("a finder that thinks to its cap at high and again at medium answers at low"):
            seen = run((524, spent), (485, spent), (150, done), effort="high", deadline=1244)
            self.assertEqual((seen.error, seen.result, seen.efforts), (None, {"findings": []}, ["high", "medium", "low"]))
            for request in seen.requests:
                self.assertEqual((request["max_tokens"], request["thinking"]), (64000, {"type": "adaptive", "display": "summarized"}))
            self.assertIn("output cap at effort medium; retrying at low", seen.out.getvalue())
        with self.subTest("from xhigh, a second cap also goes straight to low"):
            seen = run(spent, spent, done)
            self.assertEqual((seen.result, seen.efforts), ({"findings": []}, ["xhigh", "high", "low"]))
        # A malformed submission takes one of the finder's submission turns; the capped resends after it take none, so
        # the request at low that the log announces is still sent.
        with self.subTest("a finder that submits malformed arguments, then caps at high and medium, answers at low"):
            malformed = NS(stop_reason="tool_use", content=[NS(type="tool_use", id="m", name="submit", input=["findings"])], usage=usage(50))
            seen = run(malformed, spent, spent, done, effort="high")
            self.assertEqual((seen.error, seen.result, seen.efforts), (None, {"findings": []}, ["high", "high", "medium", "low"]))
            self.assertIn("output cap at effort medium; retrying at low", seen.out.getvalue())
        with self.subTest("a reply that caps at low fails the review, naming the effort"):
            seen = run(spent, spent, spent, effort="high")
            self.assertEqual(seen.efforts, ["high", "medium", "low"])
            self.assertEqual(str(seen.error), "the finder reply reached its 64000-token output cap at effort low")
        with self.subTest("no lower effort is tried once the finder's deadline has passed"):
            seen = run((524, spent), (485, spent), done, effort="high")
            self.assertEqual(seen.efforts, ["high", "medium"])
            self.assertEqual(str(seen.error), "the finder reply reached its 64000-token output cap at effort medium")
        # Sonnet 5.5 takes about the finder's 600 s box to think to its cap, and the finder of run 51021179909 (#11332)
        # reached it 1.7 s past the box. The resend gets a box of its own, so only the deadline makes a cap late.
        with self.subTest("a reply capped just past its box, with the deadline far off, goes down a level"):
            seen = run((602, spent), (300, done), effort="high", deadline=1500)
            self.assertEqual((seen.error, seen.result, seen.efforts), (None, {"findings": []}, ["high", "medium"]))
            self.assertIn("output cap at effort high; retrying at medium", seen.out.getvalue())
        # Run 41931881745's packet 0 finder: empty after 8 s and 50 s, then thinking to its cap for 480 s, about 2 s
        # inside its 600 s box; after this request's longer waits the cap comes 12 s past it. The time chat lost to the
        # gateway does not count against the box, so the reply still goes down a level, as does one capped after a
        # third empty reply and the first longer resend.
        for label, failed in (("two", [(8, empty), (50, empty)]), ("three", [(50, empty)] * 3)):
            with self.subTest(f"a reply capped after {label} empty replies still goes down a level"):
                seen = run(*failed, (480, spent), done)
                self.assertEqual((seen.result, seen.efforts, seen.waits), ({"findings": []}, ["xhigh"] * (len(failed) + 1) + ["high"], waits[: len(failed)]))
                self.assertIn("output cap at effort xhigh; retrying at high", seen.out.getvalue())
        with self.subTest("a stall is resent at once, MODEL_MAX_RETRIES times"):
            seen = run(reviewer.StreamStalled("dropped"), done)
            self.assertEqual((seen.result, seen.waits, seen.ctx.failures), ({"findings": []}, [0], {"finder": 0}))
            seen = run(reviewer.StreamStalled("dropped"), reviewer.StreamStalled("dropped"), done)
            self.assertEqual((type(seen.error), seen.waits, seen.ctx.failures), (reviewer.StreamStalled, [0], {"finder": 1}))
        with self.subTest("a burst of four empty replies, past the old three-attempt limit, still ends in a reply"):
            seen = run(empty, empty, empty, empty, done)
            self.assertEqual((seen.result, seen.efforts, seen.waits, seen.ctx.failures), ({"findings": []}, ["xhigh"] * 5, waits, {"finder": 0}))
            self.assertEqual((seen.totals["model_calls"], seen.totals["prompt_tokens"], seen.totals["completion_tokens"]), (5, 5 * 19248, 50))
            self.assertAlmostEqual(seen.ctx.spent_usd, 5 * one + written)
        with self.subTest("empty on all five attempts, the call fails once as a gateway failure, not a spent cap"):
            seen = run(empty, empty, empty, empty, empty, done)
            self.assertRegex(reviewer.error_text(seen.error), "^ResponseFailed: .*max_tokens before Claude wrote anything")
            self.assertTrue(reviewer.transient_error(seen.error))
            self.assertEqual((seen.efforts, seen.waits, seen.ctx.failures), (["xhigh"] * 5, waits, {"finder": 1}))
            self.assertEqual((seen.totals["model_calls"], seen.totals["prompt_tokens"]), (5, 5 * 19248))
            self.assertAlmostEqual(seen.ctx.spent_usd, 5 * one)
        # A longer resend is sent only while the resent reply still has the role's whole box before the role's
        # deadline, and bills a prompt only under the cost limit. The RETRY_DELAYS resends are every transient
        # error's, so a call already past its deadline (a forced submission) or the cost limit still gets them.
        for label, limits, kept in (
            ("the fifth attempt would have 577 s of its 600 s box before a 900 s deadline", {"deadline": 900}, 3),
            ("with a 4-minute box, the fifth would have 177 s of it before a 500 s deadline", {"minutes": 4, "deadline": 500}, 3),
            ("the deadline had passed before the call, as for a forced submission", {"deadline": -1}, 2),
            ("three empty replies reached the cost limit", {"cost_limit": 2.5 * one}, 2),
            ("the first empty reply reached the cost limit, which stops only the longer resends", {"cost_limit": 0.5 * one}, 2),
        ):
            with self.subTest(f"a longer resend the review cannot afford fails at once: {label}"):
                seen = run(empty, empty, empty, empty, empty, done, **limits)
                self.assertIsInstance(seen.error, reviewer.ResponseFailed)
                self.assertEqual((seen.waits, seen.ctx.failures, seen.totals["model_calls"]), (waits[:kept], {"finder": 1}, kept + 1))
                self.assertAlmostEqual(seen.ctx.spent_usd, (kept + 1) * one)
        with self.subTest("a longer resend is not sent when its reply could not finish before the deadline"):
            # After four 50 s empty replies, the fifth attempt would start 473 s before a 996 s deadline.
            seen = run(*[(50, empty)] * 4, (480, done), done)
            self.assertIsInstance(seen.error, reviewer.ResponseFailed)
            self.assertEqual((seen.waits, seen.ctx.failures, seen.totals["model_calls"]), (waits[:3], {"finder": 1}, 4))
        with self.subTest("other gateway failures keep the RETRY_DELAYS resends, and one that will not change fails at once"):
            overloaded = [reviewer.ResponseFailed("overloaded", "server_error") for _ in range(3)]
            seen = run(*overloaded, done)
            self.assertEqual((type(seen.error), seen.waits, seen.ctx.failures, seen.totals["model_calls"]), (reviewer.ResponseFailed, waits[:2], {"finder": 1}, 0))
            seen = run(reviewer.ResponseFailed("invalid prompt", "invalid_prompt"), done)
            self.assertEqual((type(seen.error), seen.waits, seen.ctx.failures), (reviewer.ResponseFailed, [], {"finder": 1}))
        with self.subTest("calls that fail together resend apart, by a spread each request fixes"):
            # The finders on two packets share the prompt but not the cache key; a packet's scouts share the key
            # but not their share.
            finders = [run(empty, done, cache_key=f"dottore-pr-p{index}").waits for index in (0, 1)]
            scouts = [run(empty, done, role="scout", cache_key="dottore-pr-s0", prompt=f"Gather for {name}.").waits for name in "ab"]
            self.assertEqual((finders, scouts), ([[16], [20]], [[18], [20]]))
            self.assertEqual(run(empty, done, cache_key="dottore-pr-p0").waits, [16])
        keep_places = {"type": "function", "function": {"name": "keep_places", "description": "Keep.", "parameters": {"type": "object"}}}
        place = {"path": "a.py", "start": 1, "end": 2, "why": "caller"}
        read = NS(stop_reason="tool_use", usage=usage(50), content=[
            NS(type="tool_use", id="r", name="read_file", input={"path": "a.py"}),
            NS(type="tool_use", id="k", name="keep_places", input={"places": [place]}),
        ])
        with self.subTest("a keep run whose later call fails on every resend ends with what it kept"):
            seen = run(read, *[empty] * 5, role="scout", tool=keep_places, keep="places", reads=10, chars=100000, max_tokens=16000)
            self.assertEqual((seen.error, seen.result), (None, {"places": [place]}))
            self.assertEqual((seen.efforts, seen.waits, seen.totals["stop_error"]), (["xhigh"] * 6, [17, 51, 113, 120], 1))
            self.assertIn("scout call failed; ending with the 1 kept: ResponseFailed", seen.out.getvalue())
        with self.subTest("a keep run that has kept nothing still fails"):
            seen = run(*[empty] * 5, role="scout", tool=keep_places, keep="places", reads=10, chars=100000, max_tokens=16000)
            self.assertIsInstance(seen.error, reviewer.ResponseFailed)

    def test_an_empty_incomplete_response_is_resent_unless_filtered(self):
        def reply(reason, output, items=()):
            response = NS(output=list(items), usage=NS(input_tokens=10, output_tokens=output),
                          incomplete_details=NS(reason=reason), status="incomplete")
            class Stream(list):
                def __enter__(self): return self
                def __exit__(self, *args): return False
            client = NS(responses=NS(create=lambda **request: Stream([NS(type="response.incomplete", response=response)])))
            modules = {"openai": NS(Timeout=lambda *args, **kwargs: None, APIConnectionError=ConnectionError),
                       "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError)}
            settings = {"slot": "large", "model": "gpt-5.6-sol", "effort": "xhigh", "max_tokens": 0}
            with patch.dict(sys.modules, modules):
                return reviewer.responses_reply(NS(clients={"large": client}), settings, [{"role": "user", "content": "Review."}], [], "auto", 600, reviewer.time.monotonic(), {}, "")
        # A response cut short before any output is resent like a failure without a code; a filter stops every resend.
        for reason, code in (("max_output_tokens", ""), (None, ""), ("content_filter", "content_filter")):
            with self.subTest(reason=reason):
                with self.assertRaisesRegex(reviewer.ResponseFailed, "before the model wrote anything") as stopped:
                    reply(reason, 0)
                self.assertEqual((stopped.exception.code, reviewer.transient_error(stopped.exception)), (code, not code))
                self.assertEqual(stopped.exception.usage["prompt_tokens"], 10)
        message, _ = reply("max_output_tokens", 64000, [NS(type="reasoning", encrypted_content=None)])
        self.assertEqual((message.capped, message.stop_reason), (True, "max_output_tokens"))

    def test_provider_transport_failures_use_httpx2_without_legacy_httpx(self):
        class TransportError(Exception): pass
        def fail(**request): raise TransportError("stream disconnected")
        modules = {
            "httpx": None,
            "httpx2": NS(TimeoutException=TimeoutError, TransportError=TransportError),
            "openai": NS(Timeout=lambda *args, **kwargs: None, APIConnectionError=ConnectionError),
            "anthropic": NS(Timeout=lambda *args, **kwargs: None),
        }
        client = NS(chat=NS(completions=NS(create=fail)), responses=NS(create=fail), messages=NS(stream=fail))
        ctx = NS(clients={"large": client})
        settings = {"slot": "large", "model": "claude-opus-5-5", "effort": "xhigh", "max_tokens": 64000}
        for reply in (reviewer.openai_reply, reviewer.responses_reply, reviewer.claude_reply):
            with self.subTest(provider=reply.__name__), patch.dict(sys.modules, modules):
                with self.assertRaisesRegex(reviewer.StreamStalled, "stream disconnected"):
                    reply(ctx, settings, [{"role": "user", "content": "Review."}], [], "auto", 600, 0, {}, "")

        class DroppedStream:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def __iter__(self): raise ConnectionError("SDK-wrapped disconnect")
        def connect_failure(**request): raise ConnectionError("connection never opened")
        for create, expected in ((lambda **request: DroppedStream(), reviewer.StreamStalled), (connect_failure, ConnectionError)):
            client.chat.completions.create = client.responses.create = create
            for reply in (reviewer.openai_reply, reviewer.responses_reply):
                with self.subTest(provider=reply.__name__, error=expected), patch.dict(sys.modules, modules):
                    with self.assertRaises(expected) as stopped:
                        reply(ctx, settings, [{"role": "user", "content": "Review."}], [], "auto", 600, 0, {}, "")
                    self.assertIs(type(stopped.exception), expected)

    def test_a_claude_stream_that_ends_before_message_start_is_resent(self):
        # Runs 42243084375 and 42254621875 (#8918): packet 1's finder got a 200 stream that ended before message_start,
        # on which the SDK's get_final_message fails a bare assert, and the review failed as "AssertionError: ".
        usage = NS(input_tokens=10, output_tokens=5, cache_read_input_tokens=0, cache_creation_input_tokens=0)
        done = NS(stop_reason="tool_use", content=[NS(type="tool_use", id="t", name="submit", input={"findings": []})], usage=usage)
        class MessageStream(list):
            response = NS(headers={"content-type": "text/event-stream", "request-id": "req_1"})
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def get_final_message(self):
                assert any(event.type == "message_start" for event in self)  # the SDK's check, which has no message
                return done
        def stream(**request):
            return MessageStream(streams.pop(0))
        settings = {"slot": "large", "model": "claude-sonnet-5-5", "api": "anthropic", "effort": "xhigh",
                    "max_tokens": 64000, "reads": 0, "chars": 0, "minutes": 10}
        modules = {"anthropic": NS(Timeout=lambda *args, **kwargs: None), "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError)}
        # The SDK drops pings and nameless events; any other event before message_start reaches claude_reply unparsed,
        # its error as a dict, so the error names what came instead and the headers that say who sent it.
        stalled = "the reply stream ended before Claude started (content-type text/event-stream, request-id req_1, events before message_start: "
        early = (NS(type="error", error={"type": "overloaded_error", "message": "Overloaded"}), NS(type="proxy_note"))
        for events, seen in (([], "none"), (early, "error (Overloaded), proxy_note")):
            streams = [list(events)]
            with self.subTest(seen=seen), patch.dict(sys.modules, modules):
                with self.assertRaises(reviewer.StreamStalled) as stalled_error:
                    reviewer.claude_reply(NS(clients={"large": NS(messages=NS(stream=stream))}), settings, [{"role": "user", "content": "Review."}], [], "auto", 600, reviewer.time.monotonic(), {}, "")
                self.assertEqual(str(stalled_error.exception), f"{stalled}{seen})")
        # The finder resends it at once, like a stall, and goes on to its submission.
        streams, out = [[], [NS(type="message_start")]], io.StringIO()
        ctx = NS(clients={"large": NS(messages=NS(stream=stream))}, models={"finder": settings}, failures={}, lock=threading.Lock(),
                 cost_limit=0, spent_usd=0.0, deadline=996, stats={"roles": {"finder": defaultdict(int)}})
        submit = {"type": "function", "function": {"name": "submit", "description": "Submit.", "parameters": {"type": "object"}}}
        with patch.dict(sys.modules, modules), patch.object(reviewer.time, "monotonic", lambda: 0), \
                patch.object(reviewer.time, "sleep", lambda wait: None), contextlib.redirect_stdout(out):
            result = reviewer.run_agent(ctx, "finder", [{"role": "user", "content": "Review."}], submit)
        self.assertEqual((result, streams, ctx.failures), ({"findings": []}, [], {"finder": 0}))
        self.assertIn(f"wait_s=0; StreamStalled: {stalled}none)", out.getvalue())

    def test_malformed_eager_tool_input_is_resent_without_eager_streaming(self):
        # Sonnet 5.5's finder on #9087: eagerly streamed tool input came back unquoted, which the SDK cannot parse.
        malformed = ValueError('Unable to parse tool parameter JSON from model. Please retry your request or adjust your prompt. '
                               'Error: expected value at line 1 column 20. JSON: {"change_summary": Adds a')
        done = NS(stop_reason="tool_use", content=[NS(type="tool_use", id="t", name="submit", input={"findings": []})],
                  usage=NS(input_tokens=10, output_tokens=5, cache_read_input_tokens=0, cache_creation_input_tokens=0))
        replies, eager = [malformed, done], []
        class MessageStream(list):
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def get_final_message(self):
                reply = replies.pop(0)
                if isinstance(reply, Exception):
                    raise reply
                return reply
        def stream(**request):
            eager.append([tool["eager_input_streaming"] for tool in request["tools"]])
            return MessageStream([NS(type="message_start")])
        settings = {"slot": "large", "model": "claude-sonnet-5-5", "api": "anthropic", "effort": "high",
                    "max_tokens": 64000, "reads": 0, "chars": 0, "minutes": 10}
        modules = {"anthropic": NS(Timeout=lambda *args, **kwargs: None), "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError)}
        ctx = NS(clients={"large": NS(messages=NS(stream=stream))}, models={"finder": settings}, failures={}, lock=threading.Lock(),
                 cost_limit=0, spent_usd=0.0, deadline=996, stats={"roles": {"finder": defaultdict(int)}})
        submit = {"type": "function", "function": {"name": "submit", "description": "Submit.", "parameters": {"type": "object"}}}
        out = io.StringIO()
        with patch.dict(sys.modules, modules), patch.object(reviewer.time, "monotonic", lambda: 0), \
                patch.object(reviewer.time, "sleep", lambda wait: None), contextlib.redirect_stdout(out):
            result = reviewer.run_agent(ctx, "finder", [{"role": "user", "content": "Review."}], submit)
        self.assertEqual(result, {"findings": []})
        self.assertEqual(eager, [[True], [False]])
        self.assertFalse(settings["eager_tool_input"])
        # Without eager streaming the API validates the input itself, so a second parse error is not caught again.
        replies[:] = [malformed]
        with patch.dict(sys.modules, modules), self.assertRaises(ValueError):
            reviewer.claude_reply(ctx, settings, [{"role": "user", "content": "Review."}], [submit], "auto", 600, reviewer.time.monotonic(), {}, "")

    def test_a_failed_review_names_a_silent_error_and_logs_its_traceback(self):
        # The SDK's bare assert, compiled as its installed file so the summary names it the way a run would.
        sdk = {}
        exec(compile("def get_final_message():\n    assert None is not None\n", "/opt/python/lib/python3.12/site-packages/anthropic/lib/streaming/_messages.py", "exec"), sdk)
        try:
            sdk["get_final_message"]()
        except AssertionError as error:
            log = io.StringIO()
            with contextlib.redirect_stdout(log):
                summary = reviewer.model_failure_detail(error)
        self.assertEqual(summary, "Dottore Review could not complete: AssertionError: raised at anthropic/lib/streaming/_messages.py:2 in get_final_message")
        self.assertTrue(log.getvalue().startswith("Traceback (most recent call last):"), log.getvalue())
        self.assertIn('site-packages/anthropic/lib/streaming/_messages.py", line 2, in get_final_message', log.getvalue())
        self.assertEqual(log.getvalue().splitlines()[-1], "AssertionError")
        # An error with a message, or one never raised, reads as before.
        self.assertEqual(reviewer.error_text(ValueError("bad  value")), "ValueError: bad value")
        self.assertEqual(reviewer.error_text(AssertionError()), "AssertionError: ")

    def test_chat_completions_reply_keeps_its_stop_reason(self):
        chunks = [
            NS(usage=None, choices=[NS(finish_reason=None, delta=NS(content="text", tool_calls=None))]),
            NS(usage=None, choices=[NS(finish_reason="length", delta=NS(content=None, tool_calls=None))]),
        ]
        message, _ = reviewer.read_stream(chunks, reviewer.time.monotonic(), {})
        self.assertEqual((message.content, message.stop_reason), ("text", "length"))

    def test_every_finder_starts_at_once_whatever_the_packet_count(self):
        barrier = threading.Barrier(7)
        def finder(ctx, role, messages, tools, **kwargs):
            barrier.wait(timeout=3)
            return {"findings": []}
        ctx = NS(packets=["packet"] * 7, chunks=[["a.js"]] * 7, allowed={}, models={"finder": self.FINDER}, system="system",
                 deadline=reviewer.time.monotonic() + 600, cache_key="key")
        with patch.object(reviewer, "run_agent", finder), patch.object(reviewer, "finder_count", lambda: 1), \
                patch.object(reviewer, "changed_areas", lambda *args: [("a.js", "f", 1, 9, 9)], create=True), \
                patch.object(reviewer, "finder_instructions", lambda ctx: "find"), contextlib.redirect_stdout(io.StringIO()):
            reports = reviewer.run_finders(ctx)
        self.assertEqual([index for _, index, _ in reports], list(range(7)))

    FINDER = {"slot": "large", "model": "claude-sonnet-5-5", "api": "anthropic", "effort": "high",
              "max_tokens": 64000, "reads": 0, "chars": 0, "minutes": 10}
    # A packet's changed code (changed_areas): (path, function, first changed line, last, changed lines). SMALL is under
    # MAX_FINDER_LINES, so it goes whole first, and its two parts are its two files, as they were before #11461.
    SMALL = [("src/dock.js", "open", 1, 60, 60), ("src/ui.js", "draw", 1, 50, 50)]
    NOTES = [f"This is part {number} of 2 of the packet. Review only these focus files: {path}." for number, path in ((1, "src/dock.js"), (2, "src/ui.js"))]

    # One finder on one packet, through the real chat and Claude stream code, in virtual time. A reply is (seconds, how it
    # ends): "capped", "done", "text" for one without a tool call, or an error that breaks the stream; "silent" streams
    # nothing until the process ends. whole gives the whole packet's replies by effort, and parts the parts', in order or
    # by label ("part 1 of 2"), the same one each time a part asks. The clock moves when every side find_packet sent is waiting on its reply: to the next
    # reply's end or, sooner, to the end of what find_packet waits for. Each side starts the start seconds after it is
    # sent, and its run goes on the hold seconds after chat has its reply.
    def find(self, whole, parts=((50, "done"), (50, "done")), effort="high", areas=SMALL, deadline=3600, start=0, hold=0,
             cost_limit=0, concurrency=16, prompt_tokens=45441):
        files = list(dict.fromkeys(path for path, *_ in areas))
        allowed = {path: {"RIGHT": set(range(1, 1 + sum(area[4] for area in areas if area[0] == path)))} for path in files}
        submit = reviewer.SUBMIT_FINDINGS["function"]["name"]
        turn = threading.Condition()
        clock, over = [0], []
        aside, ends, sides = set(), {}, []
        seen = NS(calls=[], times={}, closed=[], failed=[], out=io.StringIO(), reports=None, error=None)
        def usage(output):
            return NS(input_tokens=prompt_tokens, output_tokens=output, cache_read_input_tokens=0, cache_creation_input_tokens=0)
        def pause(seconds):
            with turn:
                if threading.get_ident() not in aside:
                    clock[0] += seconds
                    return
                ends[threading.get_ident()] = clock[0] + seconds
                turn.notify_all()
                turn.wait_for(lambda: over or clock[0] >= ends[threading.get_ident()])
                del ends[threading.get_ident()]
        def wait(futures, timeout=None, return_when="ALL_COMPLETED"):
            until = None if timeout is None else clock[0] + timeout
            def ready():
                done = [future for future in futures if future.done()]
                return len(done) == len(futures) or bool(done and return_when == "FIRST_COMPLETED") or (
                    return_when == "FIRST_EXCEPTION" and any(future.exception() for future in done))
            while True:
                with turn:
                    self.assertTrue(turn.wait_for(lambda: len(ends) == sum(not side.done() for side in sides), 3), "a side never settled")
                    if ready() or (until is not None and clock[0] >= until):
                        return
                    clock[0] = min([*ends.values(), *([] if until is None else [until])])
                    turn.notify_all()
        def detached(function, *args):
            def side(*args):
                aside.add(threading.get_ident())
                with turn:
                    clock[0] += start
                return function(*args)
            future = detach(side, *args)
            sides.append(future)
            def settled(future):
                with turn:
                    turn.notify_all()
            future.add_done_callback(settled)
            return future
        class Reply:
            def __init__(self, name, seconds, end):
                self.name, self.seconds, self.end, self.ended = name, seconds, end, False
            def __enter__(self): return self
            def __exit__(self, *args):
                if not self.ended:
                    seen.closed.append(self.name)
            def __iter__(self):
                yield NS(type="message_start")
                for half in (1, 2):
                    pause(self.seconds / 2)
                    if over and self.end == "silent":
                        threading.Event().wait()
                    if isinstance(self.end, Exception) and (over or half == 2):
                        raise self.end
                    yield delta(thinking="x")
                self.ended = True
            def get_final_message(self):
                if self.end == "capped":
                    return NS(stop_reason="max_tokens", content=[NS(type="thinking", model_dump=lambda **kwargs: {})], usage=usage(64000))
                if self.end == "text":
                    return NS(stop_reason="end_turn", content=[NS(type="text", text="no defects")], usage=usage(20000))
                report = {"findings": [], "change_summary": [self.name]}
                return NS(stop_reason="tool_use", content=[NS(type="tool_use", id="t", name=submit, input=report)], usage=usage(20000))
        def stream(**request):
            sent = request["output_config"]["effort"]
            for text in (block.get("text", "") for message in request["messages"] for block in message["content"]):
                if text.startswith("This is part"):
                    label = text.split(" of the packet")[0].removeprefix("This is ")
                    return Reply(text, *(parts[label] if isinstance(parts, dict) else parts[int(label.split()[1]) - 1]))
            return Reply("whole", *whole.get(sent, (0, "capped")))
        def chat(ctx, role, messages, tools, choice, cache_key="", until=None, settings=None):
            note = messages[-1]["content"] if messages[-1]["content"].startswith("This is part") else ""
            with turn:
                seen.calls.append((settings["effort"], note, messages, cache_key))
                seen.times[note.split(" of the packet")[0].removeprefix("This is ")] = clock[0]
            message = ask(ctx, role, messages, tools, choice, cache_key, until=until, settings=settings)
            if hold and threading.get_ident() in aside:
                pause(hold)
            return message
        ask, detach = reviewer.chat, getattr(reviewer, "detached", None)
        settings = {**self.FINDER, "effort": effort}
        seen.ctx = ctx = NS(packets=["packet"], chunks=[files], allowed=allowed, system="system", cache_key="key",
                            clients={"large": NS(messages=NS(stream=stream))}, models={"finder": settings}, lock=threading.Lock(),
                            deadline=deadline + reviewer.CHECKER_RESERVE_SECONDS, cost_limit=cost_limit, spent_usd=0.0,
                            failures={}, stats={"roles": {"finder": defaultdict(int)}})
        modules = {"anthropic": NS(Timeout=lambda *args, **kwargs: None), "httpx2": NS(TimeoutException=TimeoutError, TransportError=OSError)}
        with patch.dict(sys.modules, modules), patch.object(reviewer, "chat", chat), patch.object(reviewer.time, "monotonic", lambda: clock[0]), \
                patch.object(reviewer.time, "sleep", pause), patch.object(reviewer, "detached", detached, create=True), \
                patch.object(reviewer, "wait", wait, create=True), patch.object(reviewer, "MAX_CONCURRENCY", concurrency), \
                patch.object(reviewer, "changed_areas", lambda *args: list(areas), create=True), \
                patch.object(reviewer, "finder_count", lambda: 1), patch.object(reviewer, "finder_instructions", lambda ctx: "find"), \
                contextlib.redirect_stdout(seen.out):
            try:
                seen.reports = reviewer.run_finders(ctx)
            except Exception as error:
                seen.error = error
            seen.seconds, seen.sent = clock[0], len(seen.calls)
            seen.spent, seen.failures = ctx.spent_usd, dict(ctx.failures)
            # Each reply still running streams its next event, or breaks if it was going to.
            with turn:
                over.append(True)
                turn.notify_all()
            replies = parts.values() if isinstance(parts, dict) else parts
            settled = [side for side in sides if not any(end == "silent" for _, end in replies)]
            for side in settled:
                seen.failed.append(type(side.exception(timeout=3)).__name__)
        seen.efforts = [effort for effort, note, _, _ in seen.calls if not note]
        seen.parts = sorted((note, effort) for effort, note, _, _ in seen.calls if note)
        return seen

    def test_a_packet_the_finder_cannot_finish_is_reviewed_in_two_parts(self):
        notes = self.NOTES
        low = [(notes[0], "low"), (notes[1], "low")]
        reports = [("finder", 0, {"findings": [], "change_summary": [note]}) for note in notes]
        capped = {level: (500, "capped") for level in reviewer.EFFORT_LEVELS}
        # Run 49737360637: Sonnet 5.5 thought to its 64,000-token cap on the whole packet at high, medium and low.
        with self.subTest("a finder capped at high and medium on the whole packet reviews it in two parts at low"):
            seen = self.find(capped)
            self.assertIsNone(seen.error)
            self.assertEqual((seen.efforts, seen.parts, seen.reports), (["high", "medium"], low, reports))
            whole = seen.calls[0][2]
            for _, note, messages, cache_key in seen.calls:
                # The parts keep the whole packet's messages and cache key, so they read its cached prompt.
                self.assertEqual((messages[: len(whole)], cache_key), (whole, "key-p0"))
            self.assertIn("output cap at effort high; retrying at medium and, at the same time, reviewing packet 1 in 2 parts", seen.out.getvalue())
            self.assertNotIn("retrying at low", seen.out.getvalue())
        for effort, whole in (("xhigh", ["xhigh", "high"]), ("medium", ["medium"]), ("low", ["low"])):
            with self.subTest(f"from {effort}, no resend runs at low beside the parts"):
                seen = self.find(capped, effort=effort)
                self.assertEqual((seen.error, seen.efforts, seen.parts, seen.reports), (None, whole, low, reports))
        with self.subTest("a part of one function that caps at low fails the review, and the error names the part"):
            seen = self.find(capped, ((50, "done"), (50, "capped")))
            self.assertEqual(seen.efforts, ["high", "medium"])
            self.assertTrue(str(seen.error).startswith("the finder reply reached its 64000-token output cap at effort low on part 2 of 2 of packet 1"), seen.error)
        with self.subTest("a packet whose changed code is one function keeps the whole-packet ladder"):
            seen = self.find(capped, areas=self.SMALL[:1])
            self.assertEqual((seen.efforts, seen.parts), (["high", "medium", "low"], []))
            self.assertEqual(str(seen.error), "the finder reply reached its 64000-token output cap at effort low")
        # Run 50997765875 (#11327): packet 2's finder capped at high after 460.4 s, then at medium after 622.7 s, a moment
        # past the finder's deadline, and the review failed. Run 51021179909 (#11332): packet 2's capped at high after
        # 601.7 s, 1.7 s past its box and 8 minutes before its deadline, where a resend as slow ends past it.
        for run, seconds, resend, deadline in ((50997765875, 460.4, 622.7, 1083), (51021179909, 601.7, 640, 1082)):
            with self.subTest(f"run {run} ends at the finder's deadline with the parts' findings"):
                seen = self.find({"high": (seconds, "capped"), "medium": (resend, "capped")}, ((200, "done"), (300, "done")), deadline=deadline)
                self.assertEqual((seen.error, seen.efforts, seen.parts, seen.reports), (None, ["high", "medium"], low, reports))
                self.assertAlmostEqual(seen.seconds, deadline)
        with self.subTest("nothing more is sent after a first cap past the finder's deadline"):
            seen = self.find({"high": (605, "capped")}, deadline=600)
            self.assertEqual((seen.efforts, seen.parts), (["high"], []))
            self.assertEqual(str(seen.error), "the finder reply reached its 64000-token output cap at effort high")
        with self.subTest("a side that starts after the finder's deadline sends nothing, and the error names the part"):
            seen = self.find({"high": (595, "capped")}, deadline=600, start=15)
            self.assertEqual((seen.efforts, seen.parts), (["high"], []))
            self.assertTrue(str(seen.error).startswith("the finder's deadline passed before it started on part 1 of 2 of packet 1"), seen.error)

    def test_a_finders_resend_and_its_parts_run_at_once(self):
        notes = self.NOTES
        reports = [("finder", 0, {"findings": [], "change_summary": [note]}) for note in notes]
        answered = [("finder", 0, {"findings": [], "change_summary": ["whole"]})]
        def usd(*outputs, prompt=45441):
            return sum(reviewer.call_cost_usd("claude-sonnet-5-5", {"prompt_tokens": prompt, "completion_tokens": output}) for output in outputs)
        # Run 51211853450 (#11375, #11391): both packets' finders started at 00:52:00, 1,147.6 s before the finders'
        # deadline. Packet 1's capped at high after 566.4 s and at medium after 640.7 s, 60 s past the deadline, which
        # failed the review. The parts' times are ones other reviews' parts took.
        first = {"high": (566.4, "capped"), "medium": (640.7, "capped")}
        with self.subTest("#11375's first packet ends with the parts' findings at the deadline"):
            seen = self.find(first, ((180, "done"), (270, "done")), deadline=1147.6)
            self.assertEqual((seen.error, seen.reports), (None, reports))
            self.assertAlmostEqual(seen.seconds, 1147.6)
            self.assertIn("the resend at medium gave packet 1 no findings (still thinking at the finder's deadline); using its parts", seen.out.getvalue())
            # The resend is closed at its next event. It had thought for longer than the first reply took to its cap.
            self.assertEqual((seen.closed, seen.failed), (["whole"], ["CallDropped", "NoneType", "NoneType"]))
            self.assertAlmostEqual(seen.spent, usd(64000, 20000, 20000, 64000))
            self.assertEqual((seen.failures, seen.ctx.failures, seen.ctx.spent_usd), ({"finder": 0}, {"finder": 0}, seen.spent))
            self.assertEqual(seen.ctx.stats["roles"]["finder"]["model_calls"], 4)
        # Packet 2's capped at high after 601.4 s and answered at medium after 227.5 s, here once as one function and once
        # as two, where the resend's findings win.
        second = {"high": (601.4, "capped"), "medium": (227.5, "done")}
        with self.subTest("#11375's second packet, as one function, ends with the resend's findings and has no parts"):
            seen = self.find(second, areas=self.SMALL[:1], deadline=1147.6)
            self.assertEqual((seen.error, seen.reports, seen.efforts, seen.parts), (None, answered, ["high", "medium"], []))
            self.assertAlmostEqual(seen.seconds, 828.9)
        with self.subTest("a resend that answers wins, and the review waits for neither part"):
            seen = self.find(second, ((300, "done"), (400, "done")), deadline=1147.6, prompt_tokens=29842)
            self.assertEqual((seen.error, seen.reports, len(seen.parts)), (None, answered, 2))
            self.assertAlmostEqual(seen.seconds, 828.9)
            self.assertIn("the resend at medium answered for packet 1; its parts are dropped", seen.out.getvalue())
            self.assertEqual((sorted(seen.closed), seen.failed), (notes, ["NoneType", "CallDropped", "CallDropped"]))
            # 227.5 s at the pace of a reply that wrote 64,000 tokens in 601.4 s.
            self.assertAlmostEqual(seen.spent, usd(64000, 20000, 24210, 24210, prompt=29842))
            self.assertEqual((seen.failures, seen.ctx.spent_usd), ({"finder": 0}, seen.spent))
        with self.subTest("a resend that answers after its parts, before the deadline, still wins"):
            seen = self.find({"high": (500, "capped"), "medium": (400, "done")}, deadline=1147.6)
            self.assertEqual((seen.reports, seen.seconds, seen.closed), (answered, 900, []))
        with self.subTest("a resend that caps before the deadline hands over to the parts at once"):
            seen = self.find({"high": (450, "capped"), "medium": (500, "capped")}, deadline=1147.6)
            self.assertEqual((seen.reports, seen.seconds, seen.closed), (reports, 950, []))
            self.assertAlmostEqual(seen.spent, usd(64000, 64000, 20000, 20000))
        with self.subTest("a resend that fails hands over to the parts"):
            refused = reviewer.ResponseFailed("invalid prompt", "invalid_prompt")
            seen = self.find({"high": (450, "capped"), "medium": (5, refused)}, ((200, "done"), (300, "done")), deadline=1147.6)
            self.assertEqual((seen.reports, seen.seconds), (reports, 750))
            self.assertIn("gave packet 1 no findings (ResponseFailed: the response failed: invalid prompt)", seen.out.getvalue())
        with self.subTest("a resend that answers makes up for a part that caps"):
            seen = self.find({"high": (450, "capped"), "medium": (400, "done")}, ((50, "done"), (300, "capped")), deadline=1147.6)
            self.assertEqual((seen.error, seen.reports), (None, answered))
        with self.subTest("with neither side in at the deadline, the first to give findings is taken"):
            seen = self.find({"high": (600, "capped"), "medium": (600, "done")}, ((100, "done"), (550, "done")), deadline=1100)
            self.assertEqual((seen.reports, seen.seconds), (reports, 1150))
            seen = self.find({"high": (600, "capped"), "medium": (550, "done")}, ((100, "done"), (600, "done")), deadline=1100)
            self.assertEqual((seen.reports, seen.seconds), (answered, 1150))
        with self.subTest("nothing is sent once the capped reply has reached the cost limit"):
            seen = self.find(first, deadline=1147.6, cost_limit=0.2)
            self.assertIsInstance(seen.error, reviewer.CostLimitReached)
            self.assertEqual(seen.ctx.stats["roles"]["finder"]["model_calls"], 1)
            self.assertAlmostEqual(seen.ctx.spent_usd, usd(64000))
        with self.subTest("a dropped reply that breaks is not resent and does not count toward the failure breaker"):
            dropped = reviewer.StreamStalled("disconnected")
            seen = self.find(second, ((300, dropped), (400, dropped)), deadline=1147.6)
            self.assertEqual((seen.reports, seen.failed), (answered, ["NoneType", "StreamStalled", "StreamStalled"]))
            self.assertEqual((len(seen.calls), seen.ctx.failures, seen.ctx.spent_usd), (4, {"finder": 0}, seen.spent))
            self.assertNotIn("Dottore call retry", seen.out.getvalue())
        with self.subTest("a reply that ends as it is dropped is counted once"):
            spent = seen.ctx.spent_usd
            stop = threading.Event()
            stop.set()
            reviewer.charge(seen.ctx, "finder", {"model": "claude-sonnet-5-5", "stop": stop}, {"completion_tokens": 1000})
            self.assertEqual(seen.ctx.spent_usd, spent)
        with self.subTest("a side dropped just after its reply was charged is counted once"):
            # The resend's reply ends at 100 and wins at 130. Part 1's ends at 110 and its run is not over by then.
            seen = self.find({"high": (500, "capped"), "medium": (100, "done")}, ((110, "done"), (400, "done")), deadline=1147.6, hold=30)
            self.assertEqual((seen.reports, seen.seconds, seen.failed), (answered, 630, ["NoneType", "NoneType", "CallDropped"]))
            self.assertAlmostEqual(seen.spent, usd(64000, 20000, 20000, 16640))
            self.assertEqual((seen.ctx.stats["roles"]["finder"]["model_calls"], seen.ctx.spent_usd), (4, seen.spent))
        with self.subTest("a side dropped in its second call is counted for both, the second from when it was sent"):
            seen = self.find({"high": (500, "capped"), "medium": (75, "done")}, ((50, "text"), (400, "done")), deadline=1147.6)
            self.assertEqual((seen.reports, seen.failed), (answered, ["NoneType", "CallDropped", "CallDropped"]))
            self.assertAlmostEqual(seen.spent, usd(64000, 20000, 20000, 3200, 9600))
            self.assertEqual(seen.ctx.stats["roles"]["finder"]["model_calls"], 5)
        with self.subTest("a dropped side waiting to resend a failed call sends nothing more"):
            overloaded = reviewer.ResponseFailed("overloaded", "server_error")
            seen = self.find({"high": (500, "capped"), "medium": (55, "done")}, ((50, overloaded), (400, "done")), deadline=1147.6)
            self.assertEqual((seen.reports, seen.failed), (answered, ["NoneType", "CallDropped", "CallDropped"]))
            self.assertEqual(seen.ctx.failures, {"finder": 0})
            # Its failed call was not running any more, so only part 2's is counted: 55 s of the capped reply's 500.
            self.assertAlmostEqual(seen.spent, usd(64000, 20000, 7040))
        with self.subTest("only the parts are sent when three calls per finder could pass the concurrency limit"):
            seen = self.find(second, deadline=1147.6, concurrency=2)
            self.assertEqual((seen.efforts, len(seen.parts), seen.reports), (["high"], 2, reports))
            self.assertIn("output cap at effort high; skipped the resend at medium to stay within 2 calls at once; reviewing packet 1", seen.out.getvalue())
        with self.subTest("a dropped reply that streams nothing holds neither the review nor this process"):
            # Its thread is still blocked when unittest.main exits; a thread Python joins would run into the time limit below.
            seen = self.find(second, ((300, "silent"), (400, "silent")), deadline=1147.6)
            self.assertEqual(seen.reports, answered)
            self.assertAlmostEqual(seen.seconds, 828.9)

    # 300 changed lines of code in two files, over MAX_FINDER_LINES, and a file without code.
    LARGE = [("src/a.js", "load", 1, 80, 80), ("src/a.js", "save", 90, 189, 100), ("src/b.js", "draw", 1, 60, 60),
             ("src/b.js", "close", 70, 129, 60), ("README.md", "", 0, 0, 0)]

    def test_a_packet_over_the_size_starts_in_parts(self):
        # #11448's largest packet capped whole at high and at medium before its parts had their one try (#11461).
        seen = self.find({"high": (50, "done")})
        self.assertEqual((seen.error, seen.efforts, seen.parts), (None, ["high"], []))  # SMALL goes whole
        seen = self.find({}, ((50, "done"), (60, "done"), (70, "done")), areas=self.LARGE)
        notes = [
            "This is part 1 of 3 of the packet. Review only these changes, in files other parts share:\n- load in src/a.js: 80 changed lines from 1 to 80",
            "This is part 2 of 3 of the packet. Review only these changes, in files other parts share:\n- save in src/a.js: 100 changed lines from 90 to 189",
            "This is part 3 of 3 of the packet. Review only these focus files: src/b.js, README.md.",
        ]
        self.assertEqual((seen.error, seen.efforts, seen.parts), (None, [], [(note, "low") for note in notes]))
        self.assertEqual(seen.reports, [("finder", 0, {"findings": [], "change_summary": [note]}) for note in notes])
        # The first part goes ahead, so the rest read the prompt it cached: the same messages and cache key.
        self.assertEqual(seen.times, {"part 1 of 3": 0, "part 2 of 3": 8, "part 3 of 3": 8})
        for _, note, messages, cache_key in seen.calls:
            self.assertEqual(([message["content"] for message in messages[:4]], cache_key), (["system", "packet", "find", note], "key-p0"))
        self.assertIn("Dottore finder: packet 1 has 300 changed lines of code (limit 150); reviewing it in 3 parts of up to 150 lines at low: "
                      "80 (src/a.js load); 100 (src/a.js save); 120 (src/b.js draw to README.md)\n", seen.out.getvalue())

    def test_a_capped_part_is_cut_again_by_function(self):
        def usd(output, prompt=45441):
            return reviewer.call_cost_usd("claude-sonnet-5-5", {"prompt_tokens": prompt, "completion_tokens": output})
        def labels(seen):
            return [report["change_summary"][0].split(" of the packet")[0].removeprefix("This is ") for _, _, report in seen.reports]
        thirds = {f"part {number} of 3": (50, "done") for number in (1, 2, 3)}
        halves = {f"part {number} of 2 of part 3 of 3": (60, "done") for number in (1, 2)}
        with self.subTest("a capped part goes again in two, in its own place among the reports"):
            seen = self.find({}, {**thirds, "part 3 of 3": (400, "capped"), **halves}, areas=self.LARGE)
            self.assertIsNone(seen.error)
            self.assertEqual(labels(seen), ["part 1 of 3", "part 2 of 3", *halves])
            self.assertIn(("This is part 1 of 2 of part 3 of 3 of the packet. Review only these changes, in files other parts share:\n"
                           "- draw in src/b.js: 60 changed lines from 1 to 60", "low"), seen.parts)
            self.assertIn("output cap at effort low on part 3 of 3 of packet 1; reviewing it in 2 parts at low: "
                          "60 (src/b.js draw); 60 (src/b.js close to README.md)\n", seen.out.getvalue())
            self.assertAlmostEqual(seen.spent, usd(64000) + 4 * usd(20000))
        with self.subTest("above the lowest effort, the halves go one effort down"):
            with patch.object(reviewer, "part_effort", lambda effort: "medium", create=True):
                seen = self.find({}, {**thirds, "part 3 of 3": (400, "capped"), **halves}, areas=self.LARGE)
            self.assertEqual([effort for note, effort in seen.parts if "of part 3" in note], ["low", "low"])
            self.assertEqual([effort for note, effort in seen.parts if "of part 3" not in note], ["medium"] * 3)
        with self.subTest("a part of one function cannot be cut, and the error names the file and the function"):
            seen = self.find({}, {"part 1 of 3": (100, "capped"), "part 2 of 3": (400, "done"), "part 3 of 3": (400, "done")}, areas=self.LARGE)
            self.assertEqual(str(seen.error), "the finder reply reached its 64000-token output cap at effort low on part 1 of 3 of packet 1, "
                             "load in src/a.js: 80 changed lines from 1 to 80")
            # The two parts closed after 92 s are counted at 64,000 tokens in 600 s, with 16 characters of prompt.
            self.assertAlmostEqual(seen.spent, usd(64000) + 2 * usd(9813, prompt=6))
        with self.subTest("no part is cut again past the finder's deadline"):
            seen = self.find({}, {**thirds, "part 3 of 3": (400, "capped"), **halves}, areas=self.LARGE, deadline=300)
            self.assertEqual((len(seen.parts), str(seen.error)), (3, "the finder reply reached its 64000-token output cap at effort low on part 3 of 3 of packet 1"))
        with self.subTest("so is a part beside the resend of a packet that went whole"):
            areas = [(path, name, first, first + 29, 30) for path in ("src/a.js", "src/b.js") for name, first in (("load", 1), ("save", 40))]
            replies = {"part 1 of 2": (50, "done"), "part 2 of 2": (200, "capped"), "part 1 of 2 of part 2 of 2": (60, "done"), "part 2 of 2 of part 2 of 2": (60, "done")}
            seen = self.find({"high": (450, "capped"), "medium": (400, "capped")}, replies, areas=areas)
            self.assertEqual((seen.error, seen.efforts, seen.seconds), (None, ["high", "medium"], 850))
            self.assertEqual(labels(seen), ["part 1 of 2", "part 1 of 2 of part 2 of 2", "part 2 of 2 of part 2 of 2"])

    def test_one_large_file_is_cut_by_function_and_every_changed_line_has_one_part(self):
        with tempfile.TemporaryDirectory() as tree:
            root = pathlib.Path(tree)
            def git(*args):
                return subprocess.run(["git", "-C", tree, "-c", "user.name=t", "-c", "user.email=t@t", *args], check=True, capture_output=True, text=True).stdout.strip()
            def write(path, text):
                (root / path).parent.mkdir(exist_ok=True)
                (root / path).write_text(text, encoding="utf-8")
            def functions(body, last):
                return "".join(f"function f{n}() {{\n" + "".join(f"  {body}({n}, {line});\n" for line in range(40)) + "}\n" for n in range(1, 7)) + last
            git("init", "-q")
            write("src/big.js", functions("before", "function shrinks() {\n  kept();\n  dropped();\n  alsoDropped();\n}\n"))
            write("src/gone.js", "function gone() {}\n")
            write("src/named.js", "function named() {}\n")
            git("add", "-A")
            git("commit", "-qm", "old")
            write("src/big.js", functions("after", "function shrinks() {\n  kept();\n}\n") + "".join(f"const k{n} = {n};\n" for n in range(160)))
            write("tests/big.test.js", "check();\n" * 500)
            write("docs/guide.md", "Text.\n" * 500)
            git("rm", "-q", "src/gone.js")
            git("mv", "src/named.js", "src/renamed.js")
            git("add", "-A")
            git("commit", "-qm", "new")
            with patch.object(reviewer, "REPO_ROOT", root.resolve()), contextlib.redirect_stdout(io.StringIO()):
                files, allowed, removed = reviewer.changed_files("HEAD~1"), reviewer.touched_lines("HEAD~1"), reviewer.removed_lines("HEAD~1")
                ctx = NS(base="HEAD~1", packets=["packet"], chunks=[files], allowed=allowed, models={"finder": self.FINDER})
                [(areas, parts)] = reviewer.plan_finders(ctx)
                shares = reviewer.scout_shares(ctx, 0, 4)
            changed = {*allowed["src/big.js"]["RIGHT"], *removed["src/big.js"]}
            self.assertEqual(len(changed), 6 * 40 + 1 + 160)
            self.assertEqual([area for part in parts for area in part], areas)
            for line in changed:
                owners = [number for number, part in enumerate(parts) for path, _, first, last, _ in part if path == "src/big.js" and first <= line <= last]
                self.assertEqual(len(owners), 1, line)
            sizes = [sum(area[4] for area in part) for part in parts]
            self.assertEqual((sum(sizes), max(sizes) <= 150, len(parts)), (len(changed), True, 4))
            # A file without changed code in it is in one part, whole, and adds nothing to its size.
            others = [area[0] for part in parts for area in part if not area[4]]
            self.assertEqual(sorted(others), ["docs/guide.md", "src/gone.js", "src/named.js", "src/renamed.js", "tests/big.test.js"])
            # The constants at the end are no function, so the finders' parts cut them; the scouts' shares do not.
            self.assertEqual([area[4] for area in areas if area[1] == "top-level code"], [80, 80])
            self.assertEqual([area[1:] for share in shares for area in share][-1], ("top-level code", 256, 415, 160))
            self.assertEqual({area[0] for share in shares for area in share}, {"src/big.js"})

    def plan(self, *packets, finders=1, **settings):
        ctx = NS(packets=["packet"] * len(packets), models={"finder": {**self.FINDER, **settings}})
        with patch.object(reviewer, "changed_areas", lambda ctx, index, limit: list(packets[index])), \
                patch.object(reviewer, "finder_count", lambda: finders), contextlib.redirect_stdout(io.StringIO()):
            return [[sum(area[4] for area in part) for part in parts] for _, parts in reviewer.plan_finders(ctx)]

    def test_a_packets_size_decides_its_parts(self):
        def areas(path, *sizes):
            return [(path, f"f{number}", 0, 0, size) for number, size in enumerate(sizes)]
        self.assertEqual(self.plan(areas("a.js", 100, 50), areas("a.js", 100, 51), areas("a.md", 0)), [[], [100, 51], []])
        # One function over the size is one part. A model whose calls set no output cap gets its packets whole.
        self.assertEqual(self.plan(areas("a.js", 246), areas("a.js", 246, 10)), [[246], [246, 10]])
        self.assertEqual(self.plan(areas("a.js", 100, 100), api="openai", model="gpt-6-astra"), [[]])
        # Run 51430781327 (#11448): the packets whose review failed, by their changed functions. The second is
        # chat-message-css.ts, css-browser-confine.ts and a test.
        first = areas("card-css.ts", 40, 4, 1, 1, 1, 6, 2, 9, 13, 5, 1, 5, 1, 2, 4, 34)
        second = [
            *areas("chat-message-css.ts", 76, 13, 4, 3, 9, 1, 31, 1, 8, 8, 2, 2, 76, 10, 1, 4, 15, 2, 7, 21, 2, 1, 2, 3, 14, 6, 9, 12, 18, 2, 39,
                    1, 7, 5, 23, 3, 4, 7, 5, 19, 1, 6, 15, 1, 8, 1, 2, 1, 1, 1, 16, 6, 10, 2, 1, 10),
            *areas("css-browser-confine.ts", 78, 1, 1, 1, 1, 4, 5, 43, 2, 4, 4, 32, 8, 17, 4, 38, 19, 4, 6, 4, 10, 15, 9, 9, 19),
            *areas("chat-message-css-security.regression.ts", 0),
        ]
        self.assertEqual(self.plan(first, second, areas("message-css-inputs.ts", 0)), [[], [106, 128, 97, 114, 113, 134, 109, 95], []])
        # Eight packets of 2,000 lines would be over 100 parts of 150. They get 32 larger ones, two rounds of 16 calls.
        self.assertEqual(self.plan(*[areas("a.js", *[100] * 20)] * 8), [[500] * 4] * 8)

    def test_finder_calls_never_pass_the_concurrency_limit(self):
        lock, running, most, asked = threading.Lock(), [], [], []
        def finder(ctx, role, messages, tools, split=False, **options):
            note = messages[-1]["content"]
            with lock:
                running.append(note)
                most.append(len(running))
                asked.append(note)
            reviewer.time.sleep(0.01)
            with lock:
                running.remove(note)
            if note == "find":
                raise reviewer.OutputCapped("high", "medium", {}, 1)
            return {"findings": []}
        packets = [self.LARGE, self.LARGE, self.SMALL, self.SMALL, self.SMALL]
        ctx = NS(packets=["packet"] * 5, chunks=[["src/a.js", "src/b.js"]] * 5, allowed={}, models={"finder": self.FINDER}, system="system",
                 lock=threading.Lock(), deadline=reviewer.time.monotonic() + 600, cache_key="key")
        with patch.object(reviewer, "run_agent", finder), patch.object(reviewer, "finder_count", lambda: 2), \
                patch.object(reviewer, "changed_areas", lambda ctx, index, limit: list(packets[index]), create=True), \
                patch.object(reviewer, "MAX_CONCURRENCY", 4), patch.object(reviewer, "CACHE_STAGGER_SECONDS", 0), \
                patch.object(reviewer, "finder_instructions", lambda ctx: "find"), contextlib.redirect_stdout(io.StringIO()):
            reports = reviewer.run_finders(ctx)
        # For each of the two finders: three parts per large packet, and one capped call and two parts per small one.
        self.assertEqual((len(asked), len(reports)), (2 * (6 + 9), 2 * (6 + 6)))
        self.assertLessEqual(max(most), 4)

    def test_unjudged_candidates_are_recorded_and_carried_to_the_next_head(self):
        with tempfile.TemporaryDirectory() as tree:
            def git(*args):
                return subprocess.run(["git", "-C", tree, *args], check=True, capture_output=True, text=True).stdout.strip()
            git("init", "-q")
            pathlib.Path(tree, "f.py").write_text("".join(f"line {n}\n" for n in range(1, 11)))
            git("add", "f.py")
            git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "old")
            old = git("rev-parse", "HEAD")
            lines = ["new a", "new b", "new c", *(f"line {n}" for n in range(1, 11))]
            lines[10] = "line 8 rewritten"
            pathlib.Path(tree, "f.py").write_text("".join(f"{line}\n" for line in lines))
            git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "new")
            contract = {"invariant": ["The moved line is guarded."]}
            candidates = [
                reviewer.Finding("high", "f.py", 5, "Moved", "Lines above it were added.", "fix", contract),
                reviewer.Finding("medium", "f.py", 8, "Rewritten", "Its line was rewritten.", "fix", packet=None),
                reviewer.Finding("low", "f.py", 2, "Judged", "The checker rejected it.", "fix"),
                reviewer.Finding("low", "gone.py", 3, "Gone", "Its file is deleted by the next push.", "fix"),
            ]
            def check(ctx, packet, group):
                return [("rejected" if item.title == "Judged" else "unverified", item, "", []) for item in group]
            with patch.object(reviewer, "verify_file", check), ThreadPoolExecutor(2) as pool:
                _, _, counts, unjudged = reviewer.verify_candidates(NS(), candidates, pool)
            self.assertEqual(sorted(item.title for item in unjudged), ["Gone", "Moved", "Rewritten"])
            entries = reviewer.unjudged_entries(unjudged)
            partial = {"verification": counts, "unjudged_candidates": entries, "pre_merge_checks": []}
            body = reviewer.render_walkthrough(partial, [], [], [], old)
            self.assertIn(f"last-reviewed-sha={old} -->", body)
            self.assertTrue(reviewer.is_completed_review_body(body))  # so the next auto review is incremental
            none_judged = {**partial, "verification": {**counts, "rejected": 0}}
            body_none = reviewer.render_walkthrough(none_judged, [], [], [], old)
            self.assertIn("last-reviewed-sha=unrecorded", body_none)
            self.assertNotIn("dottore:unjudged=", body_none)
            # A removed line is numbered in this examination's old file, so leaving one unjudged leaves the head unrecorded.
            removed = {**partial, "unjudged_candidates": [*entries, {**entries[0], "side": "LEFT"}]}
            self.assertIn("last-reviewed-sha=unrecorded", reviewer.render_walkthrough(removed, [], [], [], old))
            # A failed review posted after the recorded one does not hide the candidates of the head the base comes from.
            walkthroughs = [{"body": body}, {"body": body_none}]
            out = io.StringIO()
            with patch.object(reviewer, "sorted_walkthrough_comments", lambda pr: walkthroughs), \
                    patch.object(reviewer, "REPO_ROOT", pathlib.Path(tree)), contextlib.redirect_stdout(out):
                carried = reviewer.carried_candidates("1", old)
                self.assertEqual(reviewer.carried_candidates("1", "0" * 40), [])
            self.assertEqual(out.getvalue().count("Dottore carried:"), 1)
            self.assertIn(f"Dottore carried: candidates=2; dropped=1; from={old[:12]}", out.getvalue())
            self.assertEqual(sorted((c.title, c.line, c.segment) for c in carried), [("Moved", 8, "carried"), ("Rewritten", 11, "carried")])
            moved = next(c for c in carried if c.title == "Moved")
            self.assertEqual((moved.fix_hint, moved.repair_contract), ("fix", contract))
            # Confirmed without new prose, the carried candidate is published with its repair.
            verdict = {"verdict": "confirmed", "evidence": [{"path": "f.py", "line": 8, "snippet": "line 5"}]}
            with patch.object(reviewer, "evidence_grounded", lambda ctx, evidence: True):
                outcome, finding, _, _ = reviewer.judge(NS(anchorable={}), moved, verdict)
            self.assertEqual((outcome, finding.fix_hint, finding.repair_contract), ("confirmed", "fix", contract))

    def test_confirmed_carried_finding_survives_incremental_publication(self):
        full = {"f.py": {"RIGHT": {10, 20}, "LEFT": set()}}
        incremental = {"f.py": {"RIGHT": {20}, "LEFT": set()}}
        candidate = reviewer.Finding("low", "f.py", 10, "Carried defect", "Still broken.", "Fix it", segment="carried")
        with patch.object(reviewer, "evidence_grounded", return_value=True):
            outcome, finding, _, _ = reviewer.judge(NS(anchorable=full), candidate, {"verdict": "confirmed"})
        self.assertEqual((outcome, finding.outside_diff), ("confirmed", False))
        report = {
            "mode": "incremental", "base_ref": "staging", "review_base": "previous", "head_sha": "a" * 40,
            "findings": [reviewer.dataclasses.asdict(finding)],
            "nitpicks": [{"path": "f.py", "line": 10, "title": "Old note", "body": "Not newly changed."}],
        }
        with tempfile.TemporaryDirectory() as tree, \
                patch.object(reviewer, "git_out", return_value="full-pr"), \
                patch.object(reviewer, "touched_lines", side_effect=lambda base: full if base == "full-pr" else incremental):
            # New, unverified finder output and nitpicks remain limited to this increment.
            fresh, _, invalid = reviewer.validate_review_items(report, "previous")
            self.assertEqual(fresh, [])
            self.assertTrue(invalid)
            previous_dir = reviewer.os.getcwd()
            try:
                reviewer.os.chdir(tree)
                pathlib.Path("review.json").write_text(reviewer.json.dumps(report), "utf-8")
                reviewer.render_review(NS(review_json="review.json", base=None, mode=None))
                published = reviewer.json.loads(pathlib.Path("review.json").read_text("utf-8"))["published"]
                inline = reviewer.json.loads(pathlib.Path("inline-comments.json").read_text("utf-8"))
                self.assertEqual(published, {"defects": 1, "notes": 0, "verdict": "Repair Required"})
                self.assertEqual([(item["path"], item["line"]) for item in inline], [("f.py", 10)])
                self.assertIn("Carried defect", pathlib.Path("review.md").read_text("utf-8"))
                # A carried file can also be absent from the entire incremental diff.
                with patch.object(reviewer, "touched_lines", side_effect=lambda base: full if base == "full-pr" else {"g.py": {"RIGHT": {20}, "LEFT": set()}}):
                    kept, _, _ = reviewer.validate_review_items(report, "previous", outside_ok=True)
                self.assertEqual([(item.path, item.line) for item in kept], [("f.py", 10)])
            finally:
                reviewer.os.chdir(previous_dir)

    def test_failed_finder_settles_active_work_and_cancels_queued_work(self):
        active = threading.Event()
        release = threading.Event()
        shutdown = threading.Event()
        returned = threading.Event()
        completed = threading.Event()
        calls = []
        futures = []
        errors = []
        lock = threading.Lock()
        class TrackedPool(ThreadPoolExecutor):
            def submit(self, *args, **kwargs):
                # The failing finder is the first one submitted, the one run_finders waits on first. Whichever
                # worker reached the lock first used to fail, and when that was the second, the review waited
                # on a finder that only this test releases.
                future = super().submit(*args, submitted=len(futures), **kwargs)
                futures.append(future)
                return future
            def shutdown(self, *args, **kwargs):
                shutdown.set()
                return super().shutdown(*args, **kwargs)
        deadline = reviewer.time.monotonic() + 600
        def finder(*args, **kwargs):
            with lock:
                calls.append(kwargs["deadline"])
            if kwargs["submitted"] == 0:
                if not active.wait(3): raise RuntimeError("Fixture worker did not start")
                raise RuntimeError("First finder failed")
            active.set()
            if not release.wait(3): raise RuntimeError("Fixture worker was not released")
            completed.set()
            return {"findings": []}
        def run():
            try:
                reviewer.run_finders(NS(packets=["packet"], chunks=[["a.js", "b.js"]], allowed={}, models={"finder": self.FINDER},
                                        system="system", deadline=deadline, cache_key="key"))
            except Exception as error:
                errors.append(str(error))
            finally:
                returned.set()
        with patch.object(reviewer, "ThreadPoolExecutor", TrackedPool), \
                patch.object(reviewer, "MAX_CONCURRENCY", 2), patch.object(reviewer, "CACHE_STAGGER_SECONDS", 0), \
                patch.object(reviewer, "run_agent", finder), patch.object(reviewer, "finder_count", return_value=4), \
                patch.object(reviewer, "changed_areas", lambda *args: list(self.SMALL), create=True), \
                patch.object(reviewer, "finder_instructions", return_value="find"), contextlib.redirect_stdout(io.StringIO()):
            thread = threading.Thread(target=run)
            thread.start()
            try:
                self.assertTrue(shutdown.wait(3))
                self.assertFalse(returned.wait(0.05), "failure escaped while a finder was still active")
                self.assertFalse(completed.is_set())
            finally:
                release.set()
                thread.join(3)
            self.assertFalse(thread.is_alive())
        self.assertEqual(errors, ["First finder failed"])
        self.assertTrue(completed.is_set())
        self.assertTrue(any(future.cancelled() for future in futures))
        self.assertTrue(all(future.done() for future in futures))
        self.assertTrue(all(value == deadline - reviewer.CHECKER_RESERVE_SECONDS for value in calls))

    def test_carried_entries_mark_a_cut_body_and_fit_their_budget(self):
        contract = {key: ["y" * 400] * 5 for key in ("invariant", "related_failure_paths", "adjacent_traps", "acceptable_fix_shapes", "expected_proof")}
        candidates = [reviewer.Finding("low", "f.py", n, "T", "x" * 700, "fix", contract) for n in range(1, reviewer.MAX_VERIFIED_CANDIDATES + 1)]
        entries = reviewer.unjudged_entries(candidates)
        self.assertEqual((len(entries[0]["body"]), entries[0]["body"][-1]), (reviewer.MAX_CARRIED_TEXT_CHARS, "…"))
        self.assertLessEqual(len(reviewer.json.dumps(entries, separators=(",", ":"))), reviewer.MAX_CARRIED_MARKER_CHARS)
        self.assertIsNotNone(entries[0]["repair_contract"])
        self.assertIsNone(entries[-1]["repair_contract"])
        # The 19 a recorded examination can leave fit at full length; text that escapes heavily is not carried.
        path = "packages/server/src/services/some/deeply/nested/module/file-name-of-typical-length.ts"
        full = [reviewer.Finding("low", path, 1234, "t" * 300, "b" * 900, "h" * 400, contract) for _ in range(reviewer.MAX_VERIFIED_CANDIDATES - 1)]
        self.assertEqual(len(reviewer.unjudged_entries(full)), reviewer.MAX_VERIFIED_CANDIDATES - 1)
        escaped = [reviewer.Finding("low", path, 1234, "é" * 300, "é" * 900, "é" * 400) for _ in range(reviewer.MAX_VERIFIED_CANDIDATES - 1)]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(reviewer.unjudged_entries(escaped), [])
        self.assertIn("Dottore unjudged: 19 candidates need", out.getvalue())
        overrun = {"verification": {"rejected": 1, "unverified": 19}, "unjudged_candidates": [], "pre_merge_checks": []}
        self.assertIn("last-reviewed-sha=unrecorded", reviewer.render_walkthrough(overrun, [], [], [], "a" * 40))

    def test_carried_candidates_take_their_place_by_severity_under_the_cap(self):
        carried = [reviewer.Finding("low", "f.py", n, f"Carried {n}", "body", "fix") for n in range(1, reviewer.MAX_VERIFIED_CANDIDATES + 1)]
        fresh = reviewer.Finding("high", "f.py", 99, "Fresh", "body", "fix")
        judged = []
        def check(ctx, packet, group):
            judged.extend(item.title for item in group)
            return [("rejected", item, "", []) for item in group]
        ctx = NS(chunks=[["f.py"]], stats={}, base="base")
        with patch.object(reviewer, "scout_bundles", lambda ctx, pool: (0, 0)), \
                patch.object(reviewer, "check_threads", lambda ctx, threads, pool: lambda: []), \
                patch.object(reviewer, "run_finders", lambda ctx: []), \
                patch.object(reviewer, "validate_review_items", lambda review, base: ([fresh], [], [])), \
                patch.object(reviewer, "verify_file", check), ThreadPoolExecutor(2) as pool:
            review = reviewer.agentic_review(ctx, "incremental", pool, carried=carried)
        self.assertIn("Fresh", judged)
        self.assertNotIn(f"Carried {reviewer.MAX_VERIFIED_CANDIDATES}", judged)
        self.assertEqual(review["verification"]["capped"], 1)

class PacketTests(unittest.TestCase):
    """What a packet shows of the test files a pull request changes, built from a small repository."""
    maxDiff = None

    def review(self, old, new, description=""):
        """The packet of a pull request that turns the old files into the new ones, None deleting one, and its run."""
        temp = tempfile.TemporaryDirectory(prefix="dottore-packet-tests-")
        self.addCleanup(temp.cleanup)
        root = pathlib.Path(temp.name).resolve() / "repo"
        root.mkdir()
        config = root.with_name("gitconfig")
        config.write_text("[core]\n\tautocrlf = false\n[user]\n\tname = t\n\temail = t@t\n", encoding="utf-8")
        for patcher in (patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": str(config), "GIT_CONFIG_NOSYSTEM": "1"}), patch.object(reviewer, "REPO_ROOT", root)):
            patcher.start()
            self.addCleanup(patcher.stop)
        def git(*args):
            subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)
        git("init", "-q")
        for files in ({"AGENTS.md": "# Agents\n", "CONTRIBUTING.md": "# Contributing\n", **old}, new):
            for path, text in files.items():
                if text is None:
                    (root / path).unlink()
                    continue
                (root / path).parent.mkdir(parents=True, exist_ok=True)
                (root / path).write_bytes(text.encode("utf-8"))
            git("add", "-A")
            git("commit", "-qm", "commit")
        with contextlib.redirect_stdout(io.StringIO()):
            files = reviewer.changed_files("HEAD~1")
            bundle = reviewer.build_bundle("HEAD~1", files, description)
        ctx = NS(base="HEAD~1", chunks=[files], bundles=[bundle], packets=[bundle], allowed=reviewer.touched_lines("HEAD~1"),
                 models={"finder": {"api": "anthropic", "model": "claude-sonnet-5-5", "effort": "high"}})
        return bundle, ctx

    def test_a_packet_with_production_code_lists_its_tests_and_shows_what_it_always_did(self):
        bundle, ctx = self.review(
            {"src/store.js": "export function load(key) {\n  return read(key);\n}\n", "tests/store.test.js": "check(load(1));\n",
             "e2e/fixture.json": "{}\n", "docs/guide.md": "Old.\n"},
            {"src/store.js": "export function load(key) {\n  return read(key, 1);\n}\n", "tests/store.test.js": "check(load(2));\n",
             "e2e/fixture.json": "[]\n", "docs/guide.md": "New.\n"},
            "Load twice",
        )
        note, shown = bundle.removeprefix("# Bundle\n").split("\n", 1)
        self.assertTrue(note.endswith("Test files are listed, not shown, and so are the tracked tests named after a changed file."))
        self.assertEqual(shown.replace(chr(96), "~"), """
# Pull Request
Load twice

# Changed Files
docs/guide.md
e2e/fixture.json
src/store.js
tests/store.test.js

Test files (2) are listed but not shown.

# Tests on Disk
Tracked test files named after a file in this packet, listed by name and not shown; read_file one when a claim turns on it. A test under another name is not listed, so absence here does not show a test is missing.

tests/store.test.js

# Changed but Excluded From Review
None.

# Diff Stat
 docs/guide.md       | 2 +-
 e2e/fixture.json    | 2 +-
 src/store.js        | 2 +-
 tests/store.test.js | 2 +-
 4 files changed, 4 insertions(+), 4 deletions(-)

# Path Rules
No additional Dottore path rules loaded.

# Guidance Index
AGENTS.md (1 lines)
  1: # Agents

CONTRIBUTING.md (1 lines)
  1: # Contributing

# Code at the PR Head
## src/store.js:1-3
~~~text
1: export function load(key) {
-      return read(key);
2+   return read(key, 1);
3: }
~~~

# Uses Outside the Diff
Where each changed function, and each name declared on a changed line, is used outside the diff.

### load (changed lines inside it; declared at src/store.js:1; uses in the repository)
Every use is inside the diff.

# Diff of Files Other Than Code
~~~diff
diff --git a/docs/guide.md b/docs/guide.md
index 5105b2f..e090817 100644
--- a/docs/guide.md
+++ b/docs/guide.md
@@ -1 +1 @@
-Old.
+New.
~~~""")
        self.assertEqual(reviewer.unread_code(ctx), [])

    def test_a_packet_of_tests_alone_shows_them_and_goes_in_parts(self):
        def cases(expected):
            return "".join(f'test("case {n}", () => {{\n  assert.equal(load({n}), {expected});\n}});\n' for n in range(100))
        bundle, ctx = self.review(
            {"e2e/a.spec.ts": cases(1), "e2e/b.spec.ts": cases(1), "e2e/fixture.json": '{"limit": 1}\n', "docs/guide.md": "Old.\n"},
            {"e2e/a.spec.ts": cases(2), "e2e/b.spec.ts": cases(2) + "// token: abc123\n", "e2e/fixture.json": '{"limit": 9}\n', "docs/guide.md": "New.\n"},
        )
        for path in ("e2e/a.spec.ts", "e2e/b.spec.ts"):
            section = bundle.split(f"## {path}:", 1)[1].split("\n## ", 1)[0]
            for n in range(100):
                self.assertIn(f"-      assert.equal(load({n}), 1);\n{3 * n + 2}+   assert.equal(load({n}), 2);\n", section)
        # What is not code is shown as a diff, and every line of a test passes the redaction.
        self.assertIn('+{"limit": 9}', bundle)
        self.assertIn("+New.", bundle)
        self.assertIn("301+ // token: [REDACTED]", bundle)
        self.assertNotIn("abc123", bundle)
        self.assertNotIn("listed but not shown", bundle)
        self.assertNotIn("Test files are listed, not shown", bundle)
        self.assertEqual(reviewer.unread_code(ctx), [])
        with contextlib.redirect_stdout(io.StringIO()):
            [(areas, parts)] = reviewer.plan_finders(ctx)
            shares = reviewer.scout_shares(ctx, 0, 4)
            around = reviewer.candidate_code(NS(bundles=["## e2e/a.spec.ts:1-9"], allowed=ctx.allowed), 0, [("e2e/a.spec.ts", 200, "RIGHT")])
        sizes = [sum(area[4] for area in part) for part in parts]
        self.assertEqual((sum(sizes), max(sizes) <= reviewer.MAX_FINDER_LINES, [area for part in parts for area in part]), (201, True, areas))
        self.assertGreater(len(parts), 1)
        self.assertEqual({area[0] for share in shares for area in share}, {"e2e/a.spec.ts", "e2e/b.spec.ts"})
        self.assertIn("200+   assert.equal(load(66), 2);", around)

    def test_a_value_in_quotes_after_a_secret_name_stays_out_of_a_packet(self):
        tick = chr(96)
        lines = {
            'open({ apiKey: "hunter 2", port: 1 });': 'open({ apiKey: "[REDACTED]", port: 1 });',
            "token = 'hunter 2';": "token = '[REDACTED]';",
            "const secret = " + tick + "hunter 2" + tick + ";": "const secret = " + tick + "[REDACTED]" + tick + ";",
            '{"password": "hunter 2", "port": 1}': '{"password": "[REDACTED]", "port": 1}',
            '<Login password="hunter 2" />': '<Login password="[REDACTED]" />',
            'run --token "hunter 2" --apply': 'run --token "[REDACTED]" --apply',
            # Quotes of another kind, escaped quotes and JSON held in a string.
            """token: "it's hunter 2", port: 1""": 'token: "[REDACTED]", port: 1',
            r'token: "a \"hunter\" 2", port: 1': 'token: "[REDACTED]", port: 1',
            r'send("{\"token\":\"hunter 2\",\"port\":1}")': r'send("{\"token\":\"[REDACTED]\",\"port\":1}")',
            r'send("{\"token\":\"a \\\"hunter\\\" 2\",\"port\":1}")': r'send("{\"token\":\"[REDACTED]\",\"port\":1}")',
            r'send("{\"token\":\"hunter 2\\\\\",\"port\":1}")': r'send("{\"token\":\"[REDACTED]\",\"port\":1}")',
            'token = """hunter 2"""': 'token = """[REDACTED]"""',
            # An opening quote that the line does not close.
            "secret = " + tick + "hunter 2, port: 1": "secret = " + tick + "[REDACTED]",
            # A second name, and names whose own values were replaced before.
            'bearer token: "hunter 2"': 'bearer [REDACTED] "[REDACTED]"',
            'log("token: ", id, { password: "hunter 2" })': 'log("token: ", id, { password: "[REDACTED]" })',
            """// don't log the token: 'hunter 2'""": """// don't log the token: '[REDACTED]'""",
            """// don't log the token: ' hunter 2'""": """// don't log the token: '[REDACTED]'""",
            'sh -c "run --token "hunter 2""': 'sh -c "run --token "[REDACTED]""',
            'sh -c "run --token "!hunter 2" --apply"': 'sh -c "run --token "[REDACTED]" --apply"',
            """send('{"token": "hunter 2"}');""": """send('{"token": "[REDACTED]"}');""",
            """// don't send token: "'hunter' 2".""": """// don't send token: "[REDACTED]".""",
        }
        bundle, _ = self.review({"tests/a.test.js": "check(1);\n"}, {"tests/a.test.js": "check(1);\n" + "\n".join(lines) + "\n"})
        for number, shown in enumerate(lines.values(), 2):
            with self.subTest(shown):
                self.assertIn(f"\n{number}+ {shown}\n", bundle)
        self.assertNotIn("hunter", bundle)
        # A line's end inside the quotes does not bring back a value that was replaced before.
        self.assertEqual(reviewer.redact_for_model('token = "hunter password:\n  hunter'), 'token = "[REDACTED]\n  [REDACTED]')
        # A changed line that its value hid as a whole stays hidden.
        self.assertEqual(reviewer.redact_for_model('+password: "a secret", hunter: 2'), "+[REDACTED-SENSITIVE-LINE]")

    def test_a_credential_after_a_scheme_word_or_a_second_name_stays_out_of_a_packet(self):
        hid, end = "[REDACTED]", chr(10)
        lines = {
            # The scheme word of an authorization header, which is replaced as it was before.
            "Authorization: Bearer hunter2": f"Authorization: {hid} {hid}",
            "Authorization: token hunter2": f"Authorization: {hid} {hid}",
            "authorization: Basic hunter2": f"authorization: {hid} {hid}",
            "AUTHORIZATION=Negotiate hunter2; run": f"AUTHORIZATION={hid} {hid}; run",
            "Proxy-Authorization: Digest hunter2": f"Proxy-Authorization: {hid} {hid}",
            "Authorization: x-access-token hunter2": f"Authorization: {hid} {hid}",
            "Authorization: Basic (7)": f"Authorization: {hid} {hid}",
            "Authorization: Basic ==x": f"Authorization: {hid} {hid}",
            'curl -H "Authorization: Bearer hunter2" -v': f'curl -H "Authorization: {hid} {hid}" -v',
            "curl -H 'Authorization: token hunter2' -v": f"curl -H 'Authorization: {hid} {hid}' -v",
            'curl -H "Authorization: Basic hunter2" -v': f'curl -H "Authorization: {hid} {hid}" -v',
            "curl -H 'Authorization: Basic hunter2' -v": f"curl -H 'Authorization: {hid} {hid}' -v",
            'Authorization: Bearer "hunter 2" -v': f'Authorization: {hid} "{hid}" -v',
            "Authorization: Basic 'hunter 2' -v": f"Authorization: {hid} '{hid}' -v",
            # A name after a name.
            "bearer token: hunter2": f"bearer {hid} {hid}",
            "bearer token = hunter2": f"bearer {hid} = {hid}",
            "secret password hunter2": f"secret {hid} {hid}",
            """run 'password token: hunter2' -v""": f"run 'password {hid} {hid}' -v",
            'run "bearer token: hunter2" -v': f'run "bearer {hid} {hid}" -v',
            "bearer access_token: hunter2": f"bearer {hid} {hid}",
            "password: {token: hunter2}": f"password: {hid} {hid}",
            "bearer: api_key=token hunter2": f"bearer: {hid} {hid}",
            # Three names, a header in a header, and a header as another name's value.
            "Authorization: Bearer token: hunter2": f"Authorization: {hid} {hid} {hid}",
            "Authorization: Basic Authorization: Basic hunter2": f"Authorization: {hid} {hid} {hid} {hid}",
            "token=authorization:Basic hunter2": f"token={hid} {hid}",
        }
        bundle, _ = self.review({"tests/a.test.js": "check(1);" + end}, {"tests/a.test.js": end.join(["check(1);", *lines, ""])})
        for number, shown in enumerate(lines.values(), 2):
            with self.subTest(shown):
                self.assertIn(f"{end}{number}+ {shown}{end}", bundle)
        self.assertNotIn("hunter", bundle)
        # A value in quotes that starts in a credential is still replaced to its end.
        self.assertEqual(reviewer.redact_for_model("""Authorization: Basic "a token: 'b" hunter'"""), f"""Authorization: {hid} "{hid}'""")
        # An added line that reads as a file heading and holds a sensitive path.
        self.assertEqual(reviewer.redact_for_model("+++ Authorization: Basic hunter2 app/.env"), "[REDACTED-SENSITIVE-PATH]")

    def test_other_lines_are_redacted_as_before(self):
        for line, shown in {
            "token: abc123": "token: [REDACTED]",
            "API_KEY=abc123; run": "API_KEY=[REDACTED]; run",
            "curl --password abc123 -v": "curl --password [REDACTED] -v",
            "secret:\n  abc123": "secret:\n  [REDACTED]",
            "token = readToken()": "token = [REDACTED]",
            'if (token === "abc") {': 'if (token =[REDACTED] "abc") {',
            # No value in quotes: an empty one, and a quote that ends the string the name is in.
            'apiKey: "",': 'apiKey: "",',
            'const token = "";': 'const token [REDACTED] "";',
            'url + "?token=" + id + "&port=" + port': 'url + "?token=" + id + "&port=" + port',
            'ask("Password: ");': 'ask("Password: ");',
            'mark = "token:"[0]': 'mark = "token:"[0]',
            'mark = "token:"||id': 'mark = "token:"||id',
            'found = "token:"!==id': 'found = "token:"!==id',
            """// don't write 'token: ' + id""": """// don't write 'token: ' + id""",
            'body = """token: """ + id': 'body = """token: """ + id',
            """send('{"token": "' + id + '"}');""": """send('{"token": "' + id + '"}');""",
            """expect(packet).toContain('"token": "');""": """expect(packet).toContain('"token": "');""",
            'value.startsWith("bearer ") ? "a" : "b"': 'value.startsWith("bearer ") ? "a" : "b"',
            # Nothing after a scheme word or a second name, or code that is not a credential.
            "Authorization: Basic": "Authorization: [REDACTED]",
            "Authorization: Bearer": "Authorization: [REDACTED]",
            "Authorization: Basic" + chr(10) + "2+ port": "Authorization: [REDACTED]" + chr(10) + "2+ port",
            "Authorization: Bearer" + chr(10) + "2+ port": "Authorization: [REDACTED]" + chr(10) + "2+ port",
            # The sign that ends the line gives the name the next line's value.
            "bearer token:" + chr(10) + "2+ port": "bearer [REDACTED]" + chr(10) + "2+ [REDACTED]",
            "password: secret": "password: [REDACTED]",
            'curl -H "Authorization: Basic" -v': 'curl -H "Authorization: [REDACTED]" -v',
            'send("Authorization: Basic " + id)': 'send("Authorization: [REDACTED] " + id)',
            "send('Authorization: Bearer ' + id)": "send('Authorization: [REDACTED] ' + id)",
            "Authorization: Basic, or none": "Authorization: [REDACTED] or none",
            "get(url, { authorization: basic });": "get(url, { authorization: [REDACTED] });",
            "get({ headers: { authorization: basic } }, 1)": "get({ headers: { authorization: [REDACTED] } }, 1)",
            'Authorization: Basic "***"': 'Authorization: [REDACTED] "***"',
            '{"Authorization": "Bearer abc123"}': '{"Authorization": "[REDACTED]"}',
            "apiKey: input.apiKey ?? null": "apiKey: [REDACTED] ?? null",
            "token = this.token === id": "token = [REDACTED] === id",
        }.items():
            with self.subTest(line):
                self.assertEqual(reviewer.redact_for_model(line), shown)

    def test_a_line_after_a_secret_name_keeps_its_number_and_mark(self):
        hid = "[REDACTED]"
        lines = [
            # A name that ends a line without a sign takes nothing from the next one.
            ("// refresh the token", "// refresh the token"),
            ("export const port = 1;", "export const port = 1;"),
            # With a sign its value is on the next line, and is read as it is on the name's own line.
            ("token:", "token:"),
            ("  hunter2", f"  {hid}"),
            ("const token =", "const token ="),
            ("  hunter2 ?? port;", f"  {hid} ?? port;"),
            ('"password":', '"password":'),
            ('  "hunter 2",', f'  "{hid}",'),
            ("Authorization: ", "Authorization: "),
            ("  Basic hunter2", f"  {hid} {hid}"),
            ("bearer token:", f"bearer {hid}"),
            ("hunter2", hid),
            # An empty line is passed over, as in text. A line that is a key itself is no value.
            ("token:", "token:"),
            ("", ""),
            ("hunter2", hid),
            ("SIGNING_TOKEN:", "SIGNING_TOKEN:"),
            ("  required: true", "  required: true"),
            ("port", "port"),
        ]
        bundle, ctx = self.review(
            {"tests/a.test.js": "check(1);\nconst apiKey =\n  hunter1;\n", "docs/a.yml": "token:\n  hunter1\nport: 1\n" + "a: 1\n" * 9,
             "docs/b.sql": "-- drop the secret\n-- of app/.env\n", "docs/secret.md": "Old.\n"},
            {"tests/a.test.js": "check(1);\nconst apiKey =\n  hunter2;\n" + "".join(line + "\n" for line, _ in lines),
             "docs/a.yml": "token:\n  hunter2\n# the token\nport: 2\n" + "a: 1\n" * 9 + "# the token\n", "docs/b.sql": "++ keep the secret\n", "docs/secret.md": "New.\n"},
            "It drops the token\n- and the port",
        )
        code = bundle.split("## tests/a.test.js:")[1].split(chr(96) * 3)[1]
        for number, (_, shown) in enumerate(lines, 4):
            with self.subTest(shown, number=number):
                self.assertIn(f"\n{number}+ {shown}\n", code)
        # A changed value under an unchanged name, on both sides of the change.
        self.assertIn(f"\n2: const apiKey =\n-      {hid};\n3+   {hid};\n", code)
        self.assertNotIn("hunter", bundle)
        # Every changed line is counted as shown, and so is every file: the next hunk and file keep their headings too.
        self.assertEqual({int(number) for number in reviewer.re.findall(r"(?m)^(\d+)\+ ", code)}, ctx.allowed["tests/a.test.js"]["RIGHT"])
        self.assertEqual(reviewer.changes_shown(bundle, ctx.allowed), {"tests/a.test.js", "docs/a.yml", "docs/b.sql"})
        diff = bundle.split(chr(96) * 3 + "diff\n")[1]
        self.assertIn(f" token:\n-  {hid}\n-port: 1\n+  {hid}\n+# the token\n+port: 2\n a: 1\n", diff)
        self.assertIn("\n+# the token\ndiff --git a/docs/b.sql b/docs/b.sql\n", diff)
        # A changed line that reads as a file heading is hidden behind its mark; a file heading is hidden as a whole.
        line, path = "[REDACTED-SENSITIVE-LINE]", "[REDACTED-SENSITIVE-PATH]"
        self.assertIn(f"--- a/docs/b.sql\n+++ b/docs/b.sql\n@@ -1,2 +1 @@\n-{line}\n-{line}\n+{line}\n{path}\n", diff)
        self.assertIn(f"\n{path}\n{path}\n@@ -1 +1 @@\n-Old.\n+New.\n", diff)
        # The description is text: its lines have no prefix, and come out as before.
        self.assertIn(f"\nIt drops the token\n{hid} and the port\n", bundle)
        for text, shown in {
            "+token:\n+  hunter2": f"+token:\n+  {hid}",
            "-token:\n+token:\n+  hunter2\n-  hunter1": f"-token:\n+token:\n+  {hid}\n-  {hid}",
            # The next line of the other version holds no value, but a word right behind its mark stays hidden, as does what
            # follows a name in the next line.
            "-  const token =\n+  const port = 1;": "-  const token =\n+  const port = 1;",
            "-token:\n+hunter2": f"-token:\n+{hid}",
            "5+ token:\n6+   access_token hunter2": f"5+ token:\n6+   {hid} {hid}",
            "+the token\n+password: access_token hunter2": f"+the token\n+password: {hid} {hid}",
            "+token : Authorization:\n+secret = " + chr(96) + "hunter 1" + chr(96) + " hunter2": f"+token : {hid}\n+[REDACTED-SENSITIVE-LINE]",
            "+token:\n+  a secret plan": "+token:\n+[REDACTED-SENSITIVE-LINE]",
            "5+ token =\n6+ ; port": "5+ token =\n6+ ; port",
            "+the token\n@@ -5,2 +5,2 @@ port\n+a": "+the token\n@@ -5,2 +5,2 @@ port\n+a",
            "-the token\n\\ No newline at end of file\n+a": "-the token\n\\ No newline at end of file\n+a",
            # Search hits, which are not one after the other in a file, and a heading of the guidance index.
            "src/a.ts:5: // the token\nsrc/b.ts:7: port": "src/a.ts:5: // the token\nsrc/b.ts:7: port",
            "src/a.ts:5: token:\nsrc/b.ts:7: port": "src/a.ts:5: token:\nsrc/b.ts:7: port",
            "docs/a.md (9 lines)\n  1: # The token\n  7: ## Port": "docs/a.md (9 lines)\n  1: # The token\n  7: ## Port",
            # Lines without a prefix, as before.
            "the token\n  port": f"the token\n  {hid}",
            "token:\n\n  hunter2": f"token:\n\n  {hid}",
            "+token:\n   hunter2": f"+token:\n   {hid}",
            "SIGNING_TOKEN:\n  required: true": f"SIGNING_TOKEN:\n  {hid} true",
        }.items():
            with self.subTest(text):
                self.assertEqual(reviewer.redact_for_model(text), shown)
        for text in ("password\n-hunter2", "password:\n+hunter2", "password\n5: hunter2"):
            self.assertEqual(reviewer.redact_for_model(text, prose=True).split("\n")[1].split()[0], hid)

    def test_a_long_line_is_redacted_in_no_noticeable_time(self):
        size = 100_000
        for line, shown in {
            'token: "' + "a b " * (size // 4) + '"': 'token: "[REDACTED]"',
            'token: "' + "a b " * (size // 4): 'token: "[REDACTED]',
            'token:"a",' * (size // 10): 'token:"[REDACTED]",' * (size // 10),
            '"token: ", ' * (size // 11): '"token: ", ' * (size // 11),
            "token" + " " * size + '"': "token" + " " * size + '"',
            # A name after a name, where following each one to the end of the line would read it thousands of times.
            "token=" * (size // 6): "token=[REDACTED]",
            "token " * (size // 6): "token" + " [REDACTED]" * (size // 6 - 1) + " ",
            "authorization: " * (size // 15): "authorization:" + " [REDACTED]" * (size // 15 - 1) + " ",
            "Authorization: " + "a " * (size // 2): "Authorization: [REDACTED] [REDACTED]" + " a" * (size // 2 - 2) + " ",
            # Lines that each end in a name, in a packet and in text, and a name before a long run of empty lines.
            "7+ the token\n" * (size // 5): ("7+ the token\n" * (size // 5))[:-1],
            "7+ f(token:\n" * (size // 5): "7+ f(token:" + "\n7+ [REDACTED]" * (size // 5 - 1),
            "a token\n" * (size // 5): "a token" + "\n[REDACTED] token" * (size // 5 - 1),
            "token" + "\n" * size: "token" + "\n" * (size - 1),
            "7+ token:" + "\n" * size + "8+ a": "7+ token:" + "\n" * size + "8+ [REDACTED]",
        }.items():
            started = time.monotonic()
            self.assertTrue(reviewer.redact_for_model(line) == shown, line[:20])
            # About 0.1 seconds here; a pattern that reads the line again for each name takes far longer.
            self.assertLess(time.monotonic() - started, 5)
        # Lines full of slashes, as changed lines: the check for sensitive file names once started over at each slash, which
        # took about a minute for the first of these.
        slashes = "+" + chr(92) * size
        paths = "+" + "a/b/" * (size // 4)
        started = time.monotonic()
        self.assertEqual(reviewer.redact_for_model(slashes + ' token: "a"'), slashes + ' token: "[REDACTED]"')
        self.assertEqual(reviewer.redact_for_model(paths), paths)
        self.assertEqual(reviewer.redact_for_model(paths + "id_rsa"), "+[REDACTED-SENSITIVE-LINE]")
        # An added line whose text starts with two plus signs and a space reads as a file heading, and goes through the
        # pattern for paths.
        self.assertEqual(reviewer.redact_for_model("+++ " + paths), "+++ " + paths)
        self.assertEqual(reviewer.redact_for_model("+++ " + paths + "id_rsa"), "+++ " + paths + "[REDACTED-SENSITIVE-PATH]")
        self.assertEqual(reviewer.redact_for_model("+++ " + paths + "secrets"), "[REDACTED-SENSITIVE-PATH]")
        for heading, shown in {
            "+++ b/app/.env": "+++ b/app/[REDACTED-SENSITIVE-PATH]",
            "--- a/keys/id_ed25519": "--- a/keys/[REDACTED-SENSITIVE-PATH]",
            "rename from home/.npmrc": "rename from home/[REDACTED-SENSITIVE-PATH]",
            "+++ b/a/.env.local/.netrc": "+++ b/a/[REDACTED-SENSITIVE-PATH]/.netrc",
            "diff --git a/src/secret-store.ts b/src/secret-store.ts": "[REDACTED-SENSITIVE-PATH]",
            "rename to docs/Credentials.md": "[REDACTED-SENSITIVE-PATH]",
            "+++ b/src/id_rsa.pub": "+++ b/src/id_rsa.pub",
        }.items():
            self.assertEqual(reviewer.redact_for_model(heading), shown)
        self.assertLess(time.monotonic() - started, 5)

    def test_a_changed_line_with_a_sensitive_file_name_is_hidden_as_before(self):
        hidden = "[REDACTED-SENSITIVE-LINE]"
        for line, shown in {
            "+cp config/.env.local /tmp": "+" + hidden,
            "-ENV_FILE=app/.env": "-" + hidden,
            "+read(home + '/.ssh/id_rsa')": "+read(home + '/.ssh/id_rsa')",
            "+~/.ssh/id_ed25519": "+" + hidden,
            "+~/.ssh/id_rsa.pub": "+~/.ssh/id_rsa.pub",
            "+C:" + chr(92) + "Users" + chr(92) + "me" + chr(92) + ".npmrc": "+" + hidden,
            "+machine example.com in ~/.netrc": "+" + hidden,
            "+const store = openSecretStore();": "+" + hidden,
            "-  credentials: include,": "-" + hidden,
            "+load('.env')": "+load('.env')",
            "+const id_rsa = 1;": "+const id_rsa = 1;",
            "+a/b/c.npmrc.bak": "+a/b/c.npmrc.bak",
            # Only a changed line is hidden as a whole.
            " cp config/.env.local /tmp": " cp config/.env.local /tmp",
        }.items():
            with self.subTest(line):
                self.assertEqual(reviewer.redact_for_model(line), shown)

    def test_a_packet_whose_production_code_is_gone_shows_its_tests(self):
        bundle, ctx = self.review(
            {"src/gone.js": "gone();\n", "src/named.js": "named();\n", "tests/a.test.js": "check(1);\n"},
            {"src/gone.js": None, "src/named.js": None, "src/renamed.js": "named();\n", "tests/a.test.js": "check(2);\n"},
        )
        self.assertIn("-    check(1);\n1+ check(2);", bundle)
        self.assertEqual(reviewer.unread_code(ctx), [])

    def test_no_text_of_a_private_test_file_enters_a_packet(self):
        bundle, ctx = self.review(
            {"tests/credentials.test.js": "hidden(1);\n", "tests/secrets.json": '{"hidden": 1}\n', "tests/secret-plan.test.js": "a();\nb();\nc();\nhidden(3);\n", "tests/a.test.js": "check(1);\n"},
            {"tests/credentials.test.js": "hidden(2);\n", "tests/secrets.json": '{"hidden": 2}\n', "tests/secret-plan.test.js": None, "tests/plan.test.js": "a();\nb();\nc();\nshown(4);\n", "tests/a.test.js": "check(2);\n"},
        )
        self.assertIn("1+ check(2);", bundle)
        self.assertIn("4+ shown(4);", bundle)
        self.assertNotIn("hidden", bundle)
        self.assertIn("Test files (3) are listed but not shown.", bundle)
        # A fixture named like a pattern brings in no other file, and one renamed from a private name is not shown.
        bundle, ctx = self.review(
            {"tests/credentials.json": "hidden 1\n", "tests/[c]redentials.json": "shown 1\n", ".env-é.txt": "hidden 2\n",
             "tests/secret-é.test.js": "a();\nb();\nc();\nhidden(5);\n"},
            {"tests/credentials.json": "hidden 3\n", "tests/[c]redentials.json": "shown 3\n", ".env-é.txt": None, "tests/moved.txt": "hidden 2\n",
             "tests/secret-é.test.js": None, "tests/plan.test.js": "a();\nb();\nc();\nshown(6);\n"},
        )
        self.assertIn("+shown 3", bundle)
        self.assertIn("4+ shown(6);", bundle)
        self.assertNotIn("hidden", bundle)
        self.assertIn("Test files (3) are listed but not shown.", bundle)

    def test_a_fixture_past_a_limit_counts_as_not_shown(self):
        old, new = ({f"tests/{name}.json": "0\n" * 3 + f"{value}\n" * 30 for name in ("a", "b b/b")} for value in (1, 2))
        full, _ = self.review(old, new)
        self.assertNotIn("listed but not shown", full)
        diff = full.split(chr(96) * 3 + "diff\n")[1]
        # The end of the second fixture's hunk header. Three unchanged lines of three characters follow it, then a changed one.
        header = diff.index("\n", diff.index("@@ ", diff.index("+++ b/tests/b b/b.json"))) + 1
        for name, limit, hidden in (
            ("MAX_SECTION_CHARS", header, 1), ("MAX_SECTION_CHARS", header + 6, 1), ("MAX_SECTION_CHARS", header + 12, 0),
            ("MAX_REVIEW_PACKET_CHARS", len(full) - len(diff) + header, 1),
        ):
            with self.subTest(name, limit=limit), patch.object(reviewer, name, limit):
                bundle, _ = self.review(old, new)
                self.assertIn("a/tests/a.json", bundle)
                self.assertEqual("Test files (1) are listed but not shown." in bundle, bool(hidden))

    def test_the_headline_says_when_no_changed_code_was_read(self):
        # A PR description that looks like quoted code does not count as code.
        old, new = {"tests/old.test.js": "check(1);\n"}, {"tests/old.test.js": None}
        bundle, ctx = self.review(old, new, "## tests/old.test.js:1-9")
        self.assertIn("No code could be quoted.", bundle)
        self.assertIn("Test files (1) are listed but not shown.", bundle)
        self.assertEqual(reviewer.unread_code(ctx), ["tests/old.test.js"])
        # The base version a scout added counts as read, and files without changed lines are not named.
        ctx.bundles[0] += "\n\n# Code the Scout Added\n\n## tests/old.test.js:1-1 at the review base (gone)\n1: check(1);"
        self.assertEqual(reviewer.unread_code(ctx), [])
        self.assertEqual(reviewer.unread_code(self.review({"src/a.js": "a();\n"}, {"src/a.js": None, "src/b.js": "a();\n"})[1]), [])
        # A heading whose changed lines the size limit cut off is no code read.
        long = "x".ljust(5000, "x") + "();\n"
        with patch.object(reviewer, "MAX_BUNDLE_CODE_CHARS", 1000):
            bundle, ctx = self.review({"tests/a.test.js": long + "check(1);\n"}, {"tests/a.test.js": long + "check(2);\n"})
        self.assertIn("## tests/a.test.js:1-2", bundle)
        self.assertIn("Test files (1) are listed but not shown.", bundle)
        self.assertEqual(reviewer.unread_code(ctx), ["tests/a.test.js"])
        # Nor is a packet cut off before its code, whatever its description holds.
        self.assertEqual(reviewer.changes_shown("# Pull Request\n## tests/a.test.js:1-2\n2+ check(2);", ctx.allowed), set())

        previous = pathlib.Path.cwd()
        os.chdir(reviewer.REPO_ROOT)
        self.addCleanup(os.chdir, previous)
        def reviewed(old, new):
            self.review(old, new)
            clean = {"change_summary": ["It drops a test."], "findings": [], "nitpicks": [], "pre_merge_checks": [], "open_questions": [], "what_i_checked": []}
            with patch.multiple(
                reviewer, ReviewReadiness=lambda pr: lambda fresh=False: None, missing_model_setup=lambda: [], role_models=lambda: {},
                review_clients=lambda models: {}, resolve_review_base=lambda pr, mode: ("HEAD~1", "staging", "f" * 40, "full"),
                ensure_local_head=lambda *args: None, review_base_commit=lambda base, *args: (base, "full"),
                patch_command_status_running=lambda *args: None, anchorable_lines=lambda allowed, *args: allowed,
                agentic_review=lambda *args: dict(clean),
            ), patch.dict(os.environ, {"DOTTORE_REVIEW_PROMPT_PATH": str(pathlib.Path(sys.argv[1]).with_name("reviewer-prompt.md"))}):
                os.environ.pop("PR_NUM", None)
                out = io.StringIO()
                with contextlib.redirect_stdout(io.StringIO()):
                    reviewer.produce_review(NS(mode="auto"))
                    reviewer.render_review(NS(review_json="review.json", base=None, mode=None))
                with contextlib.redirect_stdout(out):
                    reviewer.status_state(NS(job_status="success", review_json="review.json"))
            return pathlib.Path("review.md").read_text(encoding="utf-8").split(reviewer.SUMMARY_HEADING)[0], out.getvalue()
        unread, unread_status = reviewed(old, new)
        read, read_status = reviewed(old, {"tests/old.test.js": "check(2);\n"})
        said = "> **The changed code was not read** in " + chr(96) + "tests/old.test.js" + chr(96)
        self.assertIn(said, unread)
        self.assertNotIn("was not read", read)
        # The verdict and the commit status stay what they are for any other review.
        self.assertIn("Dottore Review: Viable\n", unread)
        self.assertEqual((unread_status, "state=success" in unread_status), (read_status, True))
        many = reviewer.render_merge_signal({"unread_code": [f"tests/{n}.js" for n in range(7)]}, [], [], [], "f" * 40)
        self.assertIn(chr(96) + "tests/4.js" + chr(96) + " and 2 more files: none of it could be quoted", many)

unittest.main(argv=["dottore-stream-progress"], verbosity=2)
`;
// The proof goes in on stdin ("-"): as a -c argument it passes Windows' 32,767-character command-line limit.
const result = spawnSync(python, ["-", reviewer], {
  input: proof,
  encoding: "utf8",
  timeout: 60_000,
  env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
});
assert.equal(result.status, 0, `${result.error?.message ?? ""}\n${result.stdout}${result.stderr}`);
console.info("Dottore stream progress regressions passed.");
