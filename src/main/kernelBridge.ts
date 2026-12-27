/**
 * The Python program that stands between Stemma and a Jupyter kernel. It
 * runs in the Python of the settings (so in the user's conda environment),
 * starts the kernel with jupyter_client, and speaks JSON, one message a
 * line, on its standard input and output:
 *
 * In:  {"op": "execute", "id": "...", "code": "..."}
 *      {"op": "input", "value": "..."}
 *      {"op": "interrupt"} | {"op": "restart"} | {"op": "shutdown"}
 * Out: {"type": "started", "kernel": {...}}  once the kernel answers
 *      {"type": "status", "state": "busy" | "idle" | "restarting" | "dead"}
 *      {"type": "count", "id": "...", "count": 3}
 *      {"type": "output", "id": "...", "output": {...nbformat output...}}
 *      {"type": "clear", "id": "...", "wait": false}
 *      {"type": "input", "id": "...", "prompt": "...", "password": false}
 *      {"type": "done", "id": "...", "status": "ok" | "error" | "aborted", "durationMs": 123.4?}
 *      {"type": "fail", "message": "...", "missing": true?}
 *
 * A missing named kernel must never silently execute code in IPython.
 * Only an unnamed notebook defaults to Python. With "own" as the
 * third argument, the IPython kernel of this Python is used whatever kernel
 * specs are installed: a "python3" spec of another Python would otherwise
 * win, and its Python may not have the user's packages.
 *
 * A Python kernel is first given SETUP, quietly (no count, no output): it
 * lets Matplotlib draw Chinese, Japanese and Korean text, which its own
 * font lacks, with a font of the system, once Matplotlib's fonts load.
 */
export const KERNEL_BRIDGE = String.raw`
import json, os, sys, threading, time, queue, traceback

out_lock = threading.Lock()
real_stdout = sys.stdout

def send(message):
    line = json.dumps(message, ensure_ascii=False)
    with out_lock:
        real_stdout.write(line + "\n")
        real_stdout.flush()

try:
    from jupyter_client import KernelManager
    from jupyter_client.kernelspec import KernelSpecManager
except Exception as error:
    send({"type": "fail", "missing": True, "message": str(error)})
    sys.exit(1)

wanted = sys.argv[1] if len(sys.argv) > 1 else ""
cwd = sys.argv[2] if len(sys.argv) > 2 else None
own = len(sys.argv) > 3 and sys.argv[3] == "own"
specs = KernelSpecManager()
name = "python3"
if own:
    # An explicit Python always launches its own ipykernel, unlike a named spec.
    try:
        import ipykernel_launcher
    except ImportError as error:
        send({"type": "fail", "missing": True, "message": str(error)})
        sys.exit(1)
    import atexit, platform, shutil, tempfile
    spec_root = tempfile.mkdtemp(prefix="stemma-kernel-")
    atexit.register(shutil.rmtree, spec_root, True)
    os.makedirs(os.path.join(spec_root, "stemma-python"))
    with open(os.path.join(spec_root, "stemma-python", "kernel.json"), "w") as spec_file:
        json.dump({
            "argv": [sys.executable, "-m", "ipykernel_launcher", "-f", "{connection_file}"],
            "display_name": "Python " + platform.python_version(),
            "language": "python",
        }, spec_file)
    specs = KernelSpecManager(kernel_dirs=[spec_root])
    name = "stemma-python"
elif wanted:
    try:
        specs.get_kernel_spec(wanted)
        name = wanted
    except Exception as error:
        send({"type": "fail", "unavailable": True, "message": str(error)})
        sys.exit(1)

try:
    manager = KernelManager(kernel_name=name, kernel_spec_manager=specs)
    manager.start_kernel(cwd=cwd)
    client = manager.blocking_client()
    client.start_channels()
    client.wait_for_ready(timeout=120)
except Exception as error:
    send({"type": "fail", "message": "".join(traceback.format_exception_only(type(error), error)).strip()})
    try:
        manager.shutdown_kernel(now=True)
    except Exception:
        pass
    sys.exit(1)

def program_of(argv):
    # A spec names its program as a path, or as a command found on the PATH.
    if not argv:
        return sys.executable
    first = argv[0]
    if first in ("python", "python3", "{python}"):
        return sys.executable if first == "{python}" else (__import__("shutil").which(first) or first)
    return first

try:
    spec = manager.kernel_spec
    display = spec.display_name
    language = spec.language
    program = program_of(spec.argv)
except Exception:
    display, language, program = name, "python", sys.executable

# Runs in the kernel before anything else, so that plots can show Chinese:
# Matplotlib's own font has no such characters and draws boxes for them.
# Matplotlib is not imported for this; the font is added once it loads.
SETUP = r'''
def __stemma_setup():
    import sys

    # Fonts with Chinese (and Japanese, Korean) characters, by the names
    # Matplotlib knows them by: macOS, Windows, then Linux.
    wanted = [
        "PingFang SC", "Hiragino Sans GB", "Heiti SC", "STHeiti", "Arial Unicode MS", "Songti SC",
        "Microsoft YaHei", "DengXian", "SimHei", "SimSun",
        "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "Source Han Sans CN",
        "WenQuanYi Micro Hei", "WenQuanYi Zen Hei", "Droid Sans Fallback",
        "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", "Apple SD Gothic Neo", "Malgun Gothic",
    ]

    def add_fallback(font_manager):
        import matplotlib
        params = matplotlib.rcParams
        families = list(params["font.family"])
        if any(name in families for name in wanted) or (params["font.sans-serif"] and params["font.sans-serif"][0] in wanted):
            return
        present = {entry.name for entry in font_manager.fontManager.ttflist}
        found = next((name for name in wanted if name in present), None)
        if found is None:
            return
        # A font without a plain weight is used at the nearest, which
        # Matplotlib would otherwise say below every plot.
        import logging
        class Quiet(logging.Filter):
            def filter(self, record):
                message = record.getMessage()
                return not (message.startswith("findfont: Failed to find font weight") and found in message)
        logging.getLogger("matplotlib.font_manager").addFilter(Quiet())
        version = tuple(int(part) for part in matplotlib.__version__.split(".")[:2] if part.isdigit())
        if version >= (3, 6):
            # Text keeps its usual font; characters it lacks come from this one.
            params["font.family"] = families + [found]
        else:
            params["font.sans-serif"] = [found] + [name for name in params["font.sans-serif"] if name != found]
            params["axes.unicode_minus"] = False

    def configure(module):
        try:
            add_fallback(module)
        except Exception:
            pass

    if "matplotlib.font_manager" in sys.modules:
        configure(sys.modules["matplotlib.font_manager"])
        return

    import importlib.abc

    class FontHook(importlib.abc.MetaPathFinder):
        def find_spec(self, name, path, target=None):
            if name != "matplotlib.font_manager":
                return None
            if self in sys.meta_path:
                sys.meta_path.remove(self)
            from importlib.util import find_spec
            spec = find_spec(name)
            loader = getattr(spec, "loader", None)
            run = getattr(loader, "exec_module", None)
            if run is None:
                return spec
            def exec_module(module):
                run(module)
                configure(module)
            loader.exec_module = exec_module
            return spec

    sys.meta_path.insert(0, FontHook())

__stemma_setup()
del __stemma_setup
'''

# Requests of this bridge's own, whose answers are not anyone's run.
quiet = set()

def set_up():
    if str(language).lower() != "python":
        return
    try:
        with runs_lock:
            quiet.add(client.execute(SETUP, silent=True, store_history=False, allow_stdin=False))
    except Exception:
        pass

send({"type": "started", "kernel": {"name": name, "display": display, "language": language, "python": program}})

# Which run each request of the kernel belongs to.
runs = {}
runs_lock = threading.Lock()
stopping = threading.Event()
restart_lock = threading.Lock()

def run_of(message):
    parent = message.get("parent_header", {}).get("msg_id")
    with runs_lock:
        return runs.get(parent)

def output_of(kind, content):
    if kind == "stream":
        return {"output_type": "stream", "name": content.get("name", "stdout"), "text": content.get("text", "")}
    if kind in ("display_data", "update_display_data"):
        output = {"output_type": "display_data", "data": content.get("data", {}), "metadata": content.get("metadata", {})}
        display_id = content.get("transient", {}).get("display_id")
        if display_id:
            output["display_id"] = display_id
        return output
    if kind == "execute_result":
        return {"output_type": "execute_result", "execution_count": content.get("execution_count"), "data": content.get("data", {}), "metadata": content.get("metadata", {})}
    if kind == "error":
        return {"output_type": "error", "ename": content.get("ename", ""), "evalue": content.get("evalue", ""), "traceback": content.get("traceback", [])}
    return None

def watch_iopub():
    while not stopping.is_set():
        try:
            message = client.get_iopub_msg(timeout=0.2)
        except queue.Empty:
            # The gap between the old and new processes is normal. Reporting
            # it as a crash would drop requests queued for the new kernel.
            with restart_lock:
                alive = manager.is_alive()
            if not alive:
                send({"type": "status", "state": "dead"})
                stopping.wait(1)
            continue
        except Exception:
            continue
        kind = message.get("msg_type")
        content = message.get("content", {})
        parent = message.get("parent_header", {}).get("msg_id")
        with runs_lock:
            is_quiet = parent in quiet
            if parent in probes:
                iopub_heard.set()
        if is_quiet:
            if kind == "status" and content.get("execution_state") == "idle":
                quiet.discard(parent)
            continue
        run = run_of(message)
        if kind == "status":
            state = content.get("execution_state")
            if run is None:
                if state in ("busy", "idle", "restarting", "dead"):
                    send({"type": "status", "state": state})
                continue
            send({"type": "status", "state": state})
            if state in ("busy", "idle"):
                record(run, state=state)
            continue
        if run is None:
            continue
        if kind == "execute_input":
            send({"type": "count", "id": run, "count": content.get("execution_count")})
        elif kind == "clear_output":
            send({"type": "clear", "id": run, "wait": bool(content.get("wait"))})
        else:
            output = output_of(kind, content)
            if output is not None:
                if kind == "update_display_data":
                    send({"type": "update", "id": run, "output": output})
                else:
                    send({"type": "output", "id": run, "output": output})

# A run is over once the kernel has both replied and gone idle, which come
# on different channels in either order.
ending = {}

def record(run, state=None, status=None):
    with runs_lock:
        seen = ending.setdefault(run, {"idle": False, "status": None})
        # Measure on IOPub, where busy and idle bracket just this request.
        # The shell reply may arrive either side of idle.
        if state == "busy":
            seen.setdefault("start", time.monotonic())
        if state == "idle":
            seen["idle"] = True
            if "start" in seen:
                seen["durationMs"] = (time.monotonic() - seen["start"]) * 1000
        if status is not None:
            seen["status"] = status
        if not seen["idle"] or seen["status"] is None:
            return
        del ending[run]
    result = {"type": "done", "id": run, "status": seen["status"]}
    if "durationMs" in seen and seen["status"] != "aborted":
        result["durationMs"] = seen["durationMs"]
    send(result)

# Set once a restarted kernel answers. The watchers read every channel, so
# the restart cannot wait for the answer itself as wait_for_ready() would:
# a watcher could take it first.
restarted = threading.Event()

# A restarted kernel publishes on the same port, but the subscription takes a
# moment to join it again, and what the kernel publishes before is lost: the
# outputs of a cell run right after a restart. So the restart also waits to
# hear the kernel on that channel, about a request of its own.
probes = set()
iopub_heard = threading.Event()

def watch_shell():
    while not stopping.is_set():
        try:
            message = client.get_shell_msg(timeout=0.2)
        except queue.Empty:
            continue
        except Exception:
            continue
        if message.get("msg_type") == "kernel_info_reply":
            restarted.set()
            continue
        if message.get("msg_type") != "execute_reply":
            continue
        run = run_of(message)
        if run is None:
            continue
        content = message.get("content", {})
        if content.get("execution_count") is not None and content.get("status") != "aborted":
            send({"type": "count", "id": run, "count": content.get("execution_count")})
        record(run, status=content.get("status", "ok"))

def watch_stdin():
    while not stopping.is_set():
        try:
            message = client.get_stdin_msg(timeout=0.2)
        except queue.Empty:
            continue
        except Exception:
            continue
        if message.get("msg_type") != "input_request":
            continue
        content = message.get("content", {})
        send({"type": "input", "id": run_of(message), "prompt": content.get("prompt", ""), "password": bool(content.get("password"))})

for watcher in (watch_iopub, watch_shell, watch_stdin):
    threading.Thread(target=watcher, daemon=True).start()

set_up()

for line in sys.stdin:
    try:
        command = json.loads(line)
    except ValueError:
        continue
    op = command.get("op")
    try:
        if op == "execute":
            # Held while sending, so that the watchers cannot see the kernel's
            # first answers before the request is known.
            with runs_lock:
                msg_id = client.execute(command.get("code", ""), allow_stdin=True, stop_on_error=True)
                runs[msg_id] = command.get("id")
        elif op == "input":
            client.input(command.get("value", ""))
        elif op == "interrupt":
            manager.interrupt_kernel()
        elif op == "restart":
            send({"type": "status", "state": "restarting"})
            restarted.clear()
            with restart_lock:
                manager.restart_kernel(now=True)
            # Asked until the new kernel answers, which it does once it is ready.
            deadline = time.time() + 120
            client.kernel_info()
            while not restarted.wait(1):
                if time.time() > deadline or not manager.is_alive():
                    raise RuntimeError("The kernel did not start again.")
                client.kernel_info()
            iopub_heard.clear()
            while True:
                with runs_lock:
                    probes.add(client.kernel_info())
                if iopub_heard.wait(0.5):
                    break
                if time.time() > deadline or not manager.is_alive():
                    raise RuntimeError("The kernel did not start again.")
            with runs_lock:
                probes.clear()
            set_up()
            send({"type": "status", "state": "idle"})
        elif op == "shutdown":
            break
    except Exception as error:
        send({"type": "fail", "message": "".join(traceback.format_exception_only(type(error), error)).strip()})
        if op == "execute":
            # A submission that never reached the kernel will have no reply.
            send({"type": "done", "id": command.get("id"), "status": "aborted"})

stopping.set()
try:
    client.stop_channels()
    manager.shutdown_kernel(now=True)
except Exception:
    pass
`
