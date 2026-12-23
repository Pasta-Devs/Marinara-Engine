import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// What an incremental review diffs from when the pull request merged its base branch since the last reviewed head:
// every line of its own that changed since then is in the diff, and what the base branch brought is not.
const python = ["python3", "python"].find(
  (command) =>
    spawnSync(command, ["-c", "import sys; sys.exit(sys.version_info < (3, 9))"], { timeout: 5_000 }).status === 0,
);
assert.ok(python, "Dottore review base regressions require Python 3.9 or newer");
const reviewer =
  process.argv[2] ?? fileURLToPath(new URL("../../../.github/dottore-review/dottore_review.py", import.meta.url));
const proof = String.raw`
from __future__ import annotations
import contextlib, io, json, os, pathlib, subprocess, sys, tempfile, types, unittest
from types import SimpleNamespace as NS
from unittest.mock import patch

reviewer = types.ModuleType("dottore_review_base_regression")
reviewer.__file__ = sys.argv[1]
sys.modules[reviewer.__name__] = reviewer
# Postponed annotations also let the stdlib-only proof run on macOS Python 3.9.
exec(compile(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"), sys.argv[1], "exec"), reviewer.__dict__)

def text(changes={}):
    """Fourteen lines with the numbered ones replaced: "" drops a line, and one with a line break puts in two."""
    return "".join(f"{line}\n" for n in range(1, 15) if (line := changes.get(n, f"line {n}")))

OLD, PR, BASE = text(), text({5: "pr 5"}), text({5: "base 5"})
PR_SIDE = ["f.txt", "-base 5", "+pr 5"]
SUBMODULE = "160000"

class ReviewBase(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="dottore-review-base-")
        self.addCleanup(temp.cleanup)
        self.tree = pathlib.Path(temp.name).resolve()
        (self.tree / "gitconfig").write_text("[core]\n\tautocrlf = false\n", encoding="utf-8")
        env = {"GIT_CONFIG_GLOBAL": str(self.tree / "gitconfig"), "GIT_CONFIG_NOSYSTEM": "1", "GITHUB_REPOSITORY": "Pasta-Devs/Marinara-Engine"}
        for patcher in (patch.dict(os.environ, env), patch.object(reviewer, "REPO_ROOT", self.tree)):
            patcher.start()
            self.addCleanup(patcher.stop)
        os.environ.pop("GITHUB_OUTPUT", None)
        self.git("init", "-q", "-b", "pr/head")

    def git(self, *args, stdin=b""):
        subprocess.run(["git", "-C", str(self.tree), *args], input=stdin, check=True, capture_output=True)

    def build(self, commits):
        """Commit whole trees, without a working tree: [(name, {path: text, bytes or (mode, text)}, *parents), ...]."""
        marks, stream = {}, []
        for name, files, *parents in commits:
            marks[name] = f":{len(marks) + 1}"
            ref = "refs/remotes/origin/staging" if name == "staging" else f"refs/heads/pr/{name}"
            who = f"Dottore <dottore@localhost> {1700000000 + len(marks)} +0000"
            stream += [f"commit {ref}\nmark {marks[name]}\nauthor {who}\ncommitter {who}\ndata 0\n"]
            stream += [f"{'merge' if place else 'from'} {marks[parent]}\n" for place, parent in enumerate(parents)]
            stream += ["deleteall\n"]
            for path, content in files.items():
                mode, content = content if isinstance(content, tuple) else ("100644", content)
                if mode == SUBMODULE:
                    stream += [f"M {mode} {content} {path}\n"]
                    continue
                data = content if isinstance(content, bytes) else content.encode("utf-8")
                stream += [f"M {mode} inline {path}\ndata {len(data)}\n", data, "\n"]
            stream += ["\n"]
        written = self.tree / "marks"
        stream = b"".join(part if isinstance(part, bytes) else part.encode("utf-8") for part in stream)
        self.git("fast-import", "--quiet", "--force", f"--export-marks={written}", stdin=stream)
        shas = dict(line.split() for line in written.read_text(encoding="utf-8").splitlines())
        self.commits = {name: shas[mark] for name, mark in marks.items()}

    def review_base(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            base, mode = reviewer.review_base_commit(self.commits["passed"], "staging", "incremental")
        return base, mode, out.getvalue()

    def read(self, base):
        """What the review reads from this base: the changed paths and lines, and where each added line stands at the head."""
        shown, added, line = [], set(), None
        for row in reviewer.run_git_raw(reviewer.diff_command(base, "--find-renames", "--unified=0")).splitlines():
            if row.startswith("diff --git "):
                line = None
            elif row.startswith("@@ "):
                line = int(row.split("+")[1].split(" ")[0].split(",")[0])
            elif row.startswith("+++ b/"):
                path = row[6:]
                shown.append(path)
            elif line is not None:
                shown.append(row)
                if row.startswith("+"):
                    added.add((path, line))
                    line += 1
        return shown, added

    def assert_incremental(self, expected):
        """The review stays incremental and reads exactly these lines. None goes unread that a full review shows and the
        pull request changed since the last reviewed head."""
        base, mode, log = self.review_base()
        shown, added = self.read(base)
        self.assertEqual((mode, shown), ("incremental", expected))
        self.assertLessEqual(self.read(self.commits["passed"])[1] & self.read(self.commits["staging"])[1], added)
        return log

    def merged(self, old, passed, staging, head):
        self.build([("old", old), ("passed", passed, "old"), ("staging", staging, "old"), ("head", head, "passed", "staging")])

    def test_conflicted_base_merge_shows_what_the_head_has_that_the_base_branch_does_not(self):
        pr2, base2 = text({5: "pr 5\npr 6", 6: ""}), text({5: "base 5\nbase 6", 6: ""})
        cases = {
            "keeps the pull request's side": (OLD, PR, BASE, PR, PR_SIDE),
            "keeps the base branch's side": (OLD, PR, BASE, BASE, []),
            "mixes the two sides": (OLD, pr2, base2, text({5: "base 5\npr 6", 6: ""}), ["f.txt", "-base 6", "+pr 6"]),
            "keeps both sides and adds a line neither had": (
                OLD, PR, BASE, text({5: "base 5\npr 5\nnew 5"}), ["f.txt", "+pr 5", "+new 5"],
            ),
            "drops the lines of both sides": (OLD, PR, BASE, text({5: ""}), ["f.txt", "-base 5"]),
            "goes back to the line both sides changed": (OLD, PR, BASE, OLD, ["f.txt", "-base 5", "+line 5"]),
            "quietly reverts a base change outside the conflict": (
                OLD, PR, text({5: "base 5", 12: "base 12"}), PR, [*PR_SIDE, "-base 12", "+line 12"],
            ),
            "quietly reverts a reviewed change outside the conflict": (
                OLD, text({5: "pr 5", 12: "pr 12"}), BASE, PR, [*PR_SIDE, "-pr 12", "+line 12"],
            ),
        }
        for name, (old, passed, staging, head, expected) in cases.items():
            with self.subTest(name):
                self.merged(*({"f.txt": content} for content in (old, passed, staging, head)))
                self.assert_incremental(expected)

    def test_conflicted_base_merge_beside_other_files(self):
        both = text({2: "pr 2", 12: "base 12"})
        old, passed = {"f.txt": OLD, "g.txt": OLD}, {"f.txt": PR, "g.txt": text({2: "pr 2"})}
        staging = {"f.txt": BASE, "g.txt": text({12: "base 12"}), "base.txt": "from staging\n"}
        with self.subTest("a second file merges cleanly"):
            self.merged(old, passed, staging, {"f.txt": PR, "g.txt": both, "base.txt": "from staging\n"})
            self.assert_incremental(PR_SIDE)
        with self.subTest("the merge quietly drops a file and a line the base branch brought"):
            self.merged(old, passed, staging, {"f.txt": PR, "g.txt": text({2: "pr 2"})})
            self.assert_incremental(["-from staging", *PR_SIDE, "g.txt", "-base 12", "+line 12"])
        with self.subTest("two files conflict, and the log counts them"):
            self.merged(old, {"f.txt": PR, "g.txt": PR}, {"f.txt": BASE, "g.txt": BASE}, {"f.txt": PR, "g.txt": PR})
            log = self.assert_incremental([*PR_SIDE, "g.txt", *PR_SIDE[1:]])
            self.assertIn(self.commits["passed"][:12], log)
            self.assertIn(self.commits["staging"][:12], log)
            self.assertIn("2 conflicted paths", log)
        with self.subTest("both sides add the file"):
            self.merged({"z.txt": "z\n"}, {"z.txt": "z\n", "f.txt": PR}, {"z.txt": "z\n", "f.txt": BASE}, {"z.txt": "z\n", "f.txt": PR})
            self.assert_incremental(PR_SIDE)
        with self.subTest("the pull request renamed the file"):
            self.merged({"f.txt": OLD}, {"g.txt": PR}, {"f.txt": BASE}, {"g.txt": PR})
            self.assert_incremental(["g.txt", *PR_SIDE[1:]])

    def test_commits_of_the_pull_request_around_a_conflicted_base_merge(self):
        with self.subTest("before and after the merge, inside the conflict and outside it"):
            self.build([
                ("old", {"f.txt": OLD}),
                ("passed", {"f.txt": PR}, "old"),
                ("staging", {"f.txt": BASE}, "old"),
                ("before", {"f.txt": text({1: "own 1", 5: "pr 5 again"})}, "passed"),
                ("merge", {"f.txt": text({1: "own 1", 5: "pr 5 again"})}, "before", "staging"),
                ("head", {"f.txt": text({1: "own 1", 5: "pr 5 again", 12: "own 12"}), "own.txt": "own\n"}, "merge"),
            ])
            self.assert_incremental([
                "f.txt", "-line 1", "+own 1", "-base 5", "+pr 5 again", "-line 12", "+own 12", "own.txt", "+own",
            ])
        with self.subTest("the base branch was merged twice, the first time with the conflict"):
            later = text({5: "base 5", 12: "base 12"})
            self.build([
                ("old", {"f.txt": OLD}),
                ("passed", {"f.txt": PR}, "old"),
                ("first", {"f.txt": BASE}, "old"),
                ("staging", {"f.txt": later}, "first"),
                ("merge", {"f.txt": PR}, "passed", "first"),
                ("head", {"f.txt": text({5: "pr 5", 12: "base 12"})}, "merge", "staging"),
            ])
            self.assert_incremental(PR_SIDE)

    def test_a_conflict_no_side_settles_is_reviewed_in_full(self):
        gone, kept = {"z.txt": "z\n"}, {"z.txt": "z\n", "f.txt": OLD}
        cases = {
            "changed here, deleted on the base branch": (kept, {**gone, "f.txt": PR}, gone, {**gone, "f.txt": PR}),
            "deleted here, changed on the base branch": (kept, gone, {**gone, "f.txt": BASE}, gone),
            "renamed to two names": (kept, {**gone, "pr.txt": OLD}, {**gone, "base.txt": OLD}, {**gone, "pr.txt": OLD}),
            "a binary file": ({"f.bin": b"a\0old"}, {"f.bin": b"a\0pr"}, {"f.bin": b"a\0base"}, {"f.bin": b"a\0pr"}),
            "a file against a folder": (gone, {**gone, "d": "pr\n"}, {**gone, "d/f.txt": "base\n"}, {**gone, "d/f.txt": "base\n"}),
            "a submodule": tuple({**gone, "s": (SUBMODULE, digit * 40)} for digit in "1232"),
            "a file against a link": (gone, {**gone, "f.txt": "pr\n"}, {**gone, "f.txt": ("120000", "z.txt")}, {**gone, "f.txt": "pr\n"}),
            "a text conflict beside a deleted file": (
                {"f.txt": OLD, "g.txt": OLD}, {"f.txt": PR, "g.txt": PR}, {"f.txt": BASE}, {"f.txt": PR, "g.txt": PR},
            ),
            "a text conflict beside a binary file": (
                {"f.txt": OLD, "f.bin": b"a\0old"}, {"f.txt": PR, "f.bin": b"a\0pr"}, {"f.txt": BASE, "f.bin": b"a\0base"}, {"f.txt": PR, "f.bin": b"a\0pr"},
            ),
        }
        for name, history in cases.items():
            with self.subTest(name):
                self.merged(*history)
                self.assertEqual(self.review_base()[:2], (self.commits["staging"], "full"))

    def test_a_failure_while_a_side_is_taken_is_reviewed_in_full(self):
        run = reviewer.run
        unknown = NS(returncode=129, stdout="usage: git merge-tree\n", stderr="")
        for name, failure in {"git without the option": unknown, "a timeout": subprocess.TimeoutExpired("git", 120)}.items():
            def failing(args, **kwargs):
                if "-X" not in args:
                    return run(args, **kwargs)
                if isinstance(failure, Exception):
                    raise failure
                return failure
            with self.subTest(name), patch.object(reviewer, "run", failing):
                self.merged(*({"f.txt": content} for content in (OLD, PR, BASE, PR)))
                self.assertEqual(self.review_base()[:2], (self.commits["staging"], "full"))

    def test_a_clean_base_merge_shows_only_the_pull_requests_own_changes(self):
        base = text({12: "base 12"})
        with self.subTest("nothing new"):
            self.merged({"f.txt": OLD}, {"f.txt": PR}, {"f.txt": base}, {"f.txt": text({5: "pr 5", 12: "base 12"})})
            self.assertNotIn("conflicted", self.assert_incremental([]))
        with self.subTest("a line changed in the merge"):
            self.merged({"f.txt": OLD}, {"f.txt": PR}, {"f.txt": base}, {"f.txt": text({5: "pr 5", 9: "own 9", 12: "base 12"})})
            self.assert_incremental(["f.txt", "-line 9", "+own 9"])

    def test_a_base_merge_with_nothing_new_keeps_the_last_walkthrough_without_a_model_call(self):
        def refused(*args, **kwargs):
            self.fail("a head with nothing new needs no model")
        previous = pathlib.Path.cwd()
        os.chdir(self.tree)
        self.addCleanup(os.chdir, previous)
        posted = {}
        for name, staging, head in (("clean", text({12: "base 12"}), text({5: "pr 5", 12: "base 12"})), ("conflicted", BASE, BASE)):
            self.merged({"f.txt": OLD}, {"f.txt": PR}, {"f.txt": staging}, {"f.txt": head})
            passed, head = self.commits["passed"], self.commits["head"]
            walkthrough = {"body": reviewer.render_walkthrough({"mode": "full", "change_summary": ["It changes a line."], "verification": {}, "pre_merge_checks": []}, [], [], [], passed)}
            with patch.dict(os.environ, {"PR_NUM": "42", "PR_HEAD_SHA": head}), \
                    patch.object(reviewer, "ReviewReadiness", lambda pr: lambda fresh=False: None), \
                    patch.object(reviewer, "missing_model_setup", lambda: []), \
                    patch.object(reviewer, "role_models", refused), \
                    patch.object(reviewer, "resolve_review_base", lambda pr, mode: (passed, "staging", head, "incremental")), \
                    patch.object(reviewer, "sorted_walkthrough_comments", lambda pr: [walkthrough]), \
                    patch.object(reviewer, "patch_command_status_running", lambda *args: None), \
                    contextlib.redirect_stdout(io.StringIO()):
                reviewer.produce_review(NS(mode="auto"))
                review = json.loads(pathlib.Path("review.json").read_text(encoding="utf-8"))
                reviewer.render_review(NS(review_json="review.json", base=None, mode=None))
            self.assertEqual((review["review_state"], review["pre_merge_checks"][0]["status"]), ("no_new_diff_reviewed", "pass"), name)
            body = pathlib.Path("review.md").read_text(encoding="utf-8")
            self.assertIn(f"last-reviewed-sha={head} -->", body)
            posted[name] = body.replace(head, "HEAD").replace(head[:8], "HEAD").replace(passed[:8], "PASSED")
        self.assertEqual(posted["conflicted"], posted["clean"])

unittest.main(argv=["dottore-review-base"], verbosity=2)
`;
// The proof goes in on stdin ("-"): as a -c argument it could pass Windows' 32,767-character command-line limit.
const result = spawnSync(python, ["-", reviewer], {
  input: proof,
  encoding: "utf8",
  timeout: 30_000,
  env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONUTF8: "1" },
});
assert.equal(result.status, 0, `${result.error?.message ?? ""}\n${result.stdout}${result.stderr}`);
console.info("Dottore review base regressions passed.");
