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
 *      {"type": "done", "id": "...", "status": "ok" | "error" | "aborted"}
 *      {"type": "fail", "message": "...", "missing": true?}
 *
 * The kernel named by the notebook is used when it is installed, as Jupyter
 * does; otherwise the IPython kernel of this same Python. With "own" as the
 * third argument, the IPython kernel of this Python is used whatever kernel
 * specs are installed: a "python3" spec of another Python would otherwise
 * win, and its Python may not have the user's packages.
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
    from jupyter_client.kernelspec import KernelSpecManager, NoSuchKernel
except Exception as error:
    send({"type": "fail", "missing": True, "message": str(error)})
    sys.exit(1)

wanted = sys.argv[1] if len(sys.argv) > 1 else ""
cwd = sys.argv[2] if len(sys.argv) > 2 else None
own = len(sys.argv) > 3 and sys.argv[3] == "own"
specs = KernelSpecManager()
name = "python3"
if own:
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
    except NoSuchKernel:
        pass
    except Exception:
        pass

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
send({"type": "started", "kernel": {"name": name, "display": display, "language": language, "python": program}})

# Which run each request of the kernel belongs to.
runs = {}
runs_lock = threading.Lock()
stopping = threading.Event()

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
            if not manager.is_alive():
                send({"type": "status", "state": "dead"})
                stopping.wait(1)
            continue
        except Exception:
            continue
        kind = message.get("msg_type")
        content = message.get("content", {})
        run = run_of(message)
        if kind == "status":
            state = content.get("execution_state")
            if run is None:
                if state in ("busy", "idle", "restarting", "dead"):
                    send({"type": "status", "state": state})
                continue
            send({"type": "status", "state": state})
            if state == "idle":
                end(run, idle=True)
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

def end(run, idle=False, status=None):
    with runs_lock:
        seen = ending.setdefault(run, {"idle": False, "status": None})
        if idle:
            seen["idle"] = True
        if status is not None:
            seen["status"] = status
        if not seen["idle"] or seen["status"] is None:
            return
        del ending[run]
    send({"type": "done", "id": run, "status": seen["status"]})

# Set once a restarted kernel answers. The watchers read every channel, so
# the restart cannot wait for the answer itself as wait_for_ready() would:
# a watcher could take it first.
restarted = threading.Event()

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
        end(run, status=content.get("status", "ok"))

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
            manager.restart_kernel(now=True)
            # Asked until the new kernel answers, which it does once it is ready.
            deadline = time.time() + 120
            client.kernel_info()
            while not restarted.wait(1):
                if time.time() > deadline or not manager.is_alive():
                    raise RuntimeError("The kernel did not start again.")
                client.kernel_info()
            send({"type": "status", "state": "idle"})
        elif op == "shutdown":
            break
    except Exception as error:
        send({"type": "fail", "message": "".join(traceback.format_exception_only(type(error), error)).strip()})

stopping.set()
try:
    client.stop_channels()
    manager.shutdown_kernel(now=True)
except Exception:
    pass
`
