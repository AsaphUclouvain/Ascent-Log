"""Sandboxed Python practice execution for the toolbox.

Security model (documented limitations included):
- User code NEVER runs via eval/exec in the web process.
- It runs in a one-shot subprocess (`sys.executable -c <runner>`) with:
  - a timeout (~3s),
  - restricted CPU/memory/file-size/process-count limits via `resource`
    (POSIX only; silently skipped on platforms without it),
  - a scrubbed environment (no inherited secrets),
  - cwd set to /tmp.
- Before spawning anything, the web process statically validates the
  submission with `ast`: only an allowlist of imports is accepted
  (collections, heapq, math, bisect, typing, functools, itertools) and
  dangerous names/attributes are rejected (open, __import__, eval, exec,
  compile, globals, locals, getattr, os/sys/subprocess/socket, dunders...).
- The subprocess runner itself executes with a restricted __builtins__
  set (no open/import/eval/exec) and no filesystem/network access beyond
  what the allowlisted stdlib modules provide (pure computation).

Remaining limitations (by design, stated openly):
- This is sandboxing appropriate for a local single-user practice app,
  NOT a hardened multi-tenant judge. A determined local user can still
  exfiltrate via allowed channels (e.g. heavy CPU). Do not expose this
  endpoint to untrusted network users.
- Resource limits depend on POSIX `resource`; on Windows they are
  best-effort (timeout still enforced).
"""
import ast
import json
import os
import subprocess
import sys
import textwrap

MAX_CODE_BYTES = 20_000
RUN_TIMEOUT_S = 3

ALLOWED_IMPORTS = {
    "collections", "heapq", "math", "bisect", "typing",
    "functools", "itertools",
}

BLOCKED_NAMES = {
    "open", "__import__", "eval", "exec", "compile", "globals", "locals",
    "vars", "dir", "getattr", "setattr", "delattr", "hasattr",
    "breakpoint", "exit", "quit", "help", "memoryview",
    "os", "sys", "subprocess", "socket", "pathlib", "shutil",
    "importlib", "pkgutil", "runpy", "code", "codeop",
}

_RUNNER_TEMPLATE = textwrap.dedent("""\
    import json as _json, builtins as _bm, ast as _ast
    _REAL_IMPORT = _bm.__import__
    _ALLOWED = ('collections', 'heapq', 'math', 'bisect', 'typing', 'functools', 'itertools')
    def _guarded_import(name, _g=None, _l=None, _f=(), _lv=0):
        if name.split('.')[0] not in _ALLOWED:
            raise ImportError(f"Import '{name}' is not allowed in the toolbox sandbox.")
        return _REAL_IMPORT(name, _g, _l, _f, _lv)
    _USER = __USER_CODE__
    _PRELUDE = __PRELUDE__
    _TESTS = __TESTS_JSON__
    _SAFE_BUILTINS = {
        'abs': abs, 'all': all, 'any': any, 'bool': bool, 'dict': dict,
        'divmod': divmod, 'enumerate': enumerate, 'float': float,
        'frozenset': frozenset, 'hash': hash, 'int': int, 'isinstance': isinstance,
        'issubclass': issubclass, 'iter': iter, 'len': len, 'list': list,
        'map': map, 'max': max, 'min': min, 'next': next, 'object': object,
        'pow': pow, 'print': print, 'property': property,
        'classmethod': classmethod, 'staticmethod': staticmethod,
        'range': range, 'repr': repr, 'reversed': reversed, 'round': round,
        'set': set, 'sorted': sorted, 'str': str, 'sum': sum, 'super': super,
        'tuple': tuple, 'type': type, 'zip': zip,
        'IndexError': IndexError, 'ValueError': ValueError, 'KeyError': KeyError,
        'TypeError': TypeError, 'AttributeError': AttributeError,
        'StopIteration': StopIteration, 'Exception': Exception,
        'True': True, 'False': False, 'None': None,
        '__build_class__': _bm.__build_class__,
        '__import__': _guarded_import,
    }
    _results = []
    try:
        _ns = {'__builtins__': dict(_SAFE_BUILTINS), '__name__': 'toolbox_user'}
        exec(_PRELUDE, _ns)
        exec(_USER, _ns)
    except SyntaxError as e:
        print(_json.dumps({'status': 'syntax_error',
            'message': f'{e.msg} (line {e.lineno})'}))
        raise SystemExit(0)
    except Exception as e:
        print(_json.dumps({'status': 'runtime_error',
            'message': f'{type(e).__name__}: {e}'}))
        raise SystemExit(0)
    for _t in _TESTS:
        _name = _t['name']
        try:
            # Tests may be single expressions or ;-separated statement
            # lists ending in an expression (e.g. "s=Stack(); s.push(1); s.pop()").
            # Exec leading statements, eval the trailing expression.
            _tree = _ast.parse(_t['run'])
            if not _tree.body:
                raise ValueError('empty test')
            *_init, _last = _tree.body
            _env = dict(_ns)
            for _st in _init:
                exec(compile(_ast.Module(body=[_st], type_ignores=[]), '<test>', 'exec'), _env)
            if isinstance(_last, _ast.Expr):
                _val = eval(compile(_ast.Expression(_last.value), '<test>', 'eval'), _env)
            else:
                exec(compile(_ast.Module(body=[_last], type_ignores=[]), '<test>', 'exec'), _env)
                _val = None
            if 'expect_error' in _t:
                _results.append({'name': _name, 'passed': False,
                    'expected': _t['expect_error'], 'actual': _val,
                    'error': f'expected {_t["expect_error"]} but no error was raised'})
            else:
                _exp = _t['expected']
                _ok = (_val == _exp)
                _results.append({'name': _name, 'passed': bool(_ok),
                    'expected': _exp, 'actual': _val, 'error': None})
        except Exception as e:
            if 'expect_error' in _t and type(e).__name__ == _t['expect_error']:
                _results.append({'name': _name, 'passed': True,
                    'expected': _t['expect_error'], 'actual': type(e).__name__,
                    'error': None})
            else:
                _results.append({'name': _name, 'passed': False,
                    'expected': _t.get('expected', _t.get('expect_error')),
                    'actual': None,
                    'error': f'{type(e).__name__}: {e}'})
    _passed = sum(1 for _r in _results if _r['passed'])
    print(_json.dumps({'status': 'ok', 'passed': _passed,
        'total': len(_results), 'results': _results}))
    """)


BLOCKED_ATTRS = {
    # Generator / coroutine / async generator / traceback / frame escapes
    "gi_frame", "gi_code", "gi_yieldfrom",
    "cr_frame", "cr_code", "cr_await",
    "ag_frame", "ag_code", "ag_await",
    "tb_frame", "tb_next",
    "f_back", "f_builtins", "f_globals", "f_locals", "f_code",
    # Python 2/legacy & object/string introspection vectors
    "func_globals", "func_code", "func_closure", "im_func", "im_self",
    "format", "format_map",
    "mro", "subclasses",
}


def validate_submission(code: str) -> str | None:
    """Return an error message if the submission is rejected, else None."""
    if not code or not code.strip():
        return "Submission is empty."
    if len(code.encode("utf-8")) > MAX_CODE_BYTES:
        return f"Submission too large (max {MAX_CODE_BYTES} bytes)."
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return f"Syntax error: {e.msg} (line {e.lineno})."
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            mods = []
            if isinstance(node, ast.Import):
                mods = [a.name.split(".")[0] for a in node.names]
            else:
                if node.module:
                    mods = [node.module.split(".")[0]]
            for m in mods:
                if m not in ALLOWED_IMPORTS:
                    return f"Import '{m}' is not allowed in the toolbox sandbox."
        elif isinstance(node, ast.Name) and node.id in BLOCKED_NAMES:
            return f"Name '{node.id}' is not allowed in the toolbox sandbox."
        elif isinstance(node, ast.Attribute) and (node.attr.startswith("__") or node.attr in BLOCKED_ATTRS):
            return "Restricted attribute access is not allowed."
        elif isinstance(node, ast.Name) and node.id.startswith("__") and node.id.endswith("__") and node.id not in {"__slots__", "__name__"}:
            return "Dunder name access is not allowed."
    return None


def _build_runner_script(code: str, prelude: str, tests: list) -> str:
    script = _RUNNER_TEMPLATE
    script = script.replace("__USER_CODE__", repr(code), 1)
    script = script.replace("__PRELUDE__", repr(prelude or ""), 1)
    # tests are plain Python values (str/int/list/bool/None) — inject
    # them as a Python literal via repr (NOT json.dumps: JSON true/false
    # are not valid Python).
    script = script.replace("__TESTS_JSON__", repr(tests), 1)
    return script


def run_tests(code: str, prelude: str, tests: list) -> dict:
    """Execute user code against predefined tests in a restricted subprocess."""
    err = validate_submission(code)
    if err:
        # Distinguish syntax errors for the UI.
        kind = "syntax_error" if err.startswith("Syntax error") else "rejected"
        return {"status": kind, "message": err, "passed": 0,
                "total": len(tests), "results": []}
    script = _build_runner_script(code, prelude, tests)
    clean_env = {"PATH": "/usr/bin:/bin", "PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8"}
    preexec = None
    try:
        import resource as _res  # POSIX only

        def _limits():
            try:
                _res.setrlimit(_res.RLIMIT_CPU, (2, 2))
            except Exception:
                pass
            try:
                _res.setrlimit(_res.RLIMIT_AS, (256 * 1024 * 1024, 256 * 1024 * 1024))
            except Exception:
                pass
            try:
                _res.setrlimit(_res.RLIMIT_FSIZE, (0, 0))
            except Exception:
                pass
            try:
                if hasattr(_res, "RLIMIT_NPROC"):
                    _res.setrlimit(_res.RLIMIT_NPROC, (0, 0))
            except Exception:
                pass

        preexec = _limits
    except ImportError:
        preexec = None
    try:
        proc = subprocess.run(
            [sys.executable, "-c", script],
            capture_output=True, text=True, timeout=RUN_TIMEOUT_S,
            env=clean_env, cwd="/tmp", preexec_fn=preexec,
        )
    except subprocess.TimeoutExpired:
        return {"status": "timeout",
                "message": f"Execution timed out after {RUN_TIMEOUT_S}s.",
                "passed": 0, "total": len(tests), "results": []}
    except Exception as e:
        return {"status": "runtime_error", "message": f"Runner failed: {e}",
                "passed": 0, "total": len(tests), "results": []}
    out = (proc.stdout or "").strip().splitlines()
    if not out:
        # Killed by CPU limit (SIGXCPU/SIGKILL from RLIMIT_CPU) or hung
        # past the timeout both mean: the code did not finish in time.
        if proc.returncode is not None and proc.returncode < 0:
            return {"status": "timeout",
                    "message": f"Execution did not finish in time (exceeded ~{RUN_TIMEOUT_S}s CPU limit).",
                    "passed": 0, "total": len(tests), "results": []}
        stderr = (proc.stderr or "").strip()[-500:]
        return {"status": "runtime_error",
                "message": f"No output from sandbox. {stderr}",
                "passed": 0, "total": len(tests), "results": []}
    try:
        return json.loads(out[-1])
    except Exception:
        return {"status": "runtime_error",
                "message": f"Unreadable sandbox output: {out[-1][:300]}",
                "passed": 0, "total": len(tests), "results": []}
