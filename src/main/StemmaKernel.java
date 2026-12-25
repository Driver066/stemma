import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import jdk.jshell.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Launched in source-file mode by the chosen course JDK. JShell runs user code in a separate VM. */
public class StemmaKernel {
    private static volatile JShell shell;
    private static volatile String id = "";
    private static volatile boolean waitingForInput;
    private static final AtomicInteger generation = new AtomicInteger();
    private static final BlockingQueue<byte[]> replies = new LinkedBlockingQueue<>();
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static int count;

    // One ASCII record per event. Source, user output and cell IDs can contain arbitrary characters.
    private static synchronized void send(String op, String... fields) {
        StringBuilder record = new StringBuilder(op);
        for (String value : fields)
            record.append('\t').append(Base64.getEncoder().encodeToString(value.getBytes(UTF_8)));
        System.out.println(record);
    }

    private static String decode(String s) {
        return new String(Base64.getDecoder().decode(s), UTF_8);
    }

    // Tag output inside the execution VM, before JShell multiplexes all its threads.
    // Child threads retain the cell that created them even after later cells start.
    private static final String CHANNELS = """
        class $StemmaChannels {
            static final InheritableThreadLocal<String> cell = new InheritableThreadLocal<>();
            static java.io.PrintStream wrap(java.io.PrintStream target) {
                return new java.io.PrintStream(new java.io.OutputStream() {
                    public void write(int value) { write(new byte[] { (byte) value }, 0, 1); }
                    public void write(byte[] bytes, int offset, int length) {
                        if (length == 0) return;
                        byte[] part = java.util.Arrays.copyOfRange(bytes, offset, offset + length);
                        target.println(cell.get() + "\\t" + java.util.Base64.getEncoder().encodeToString(part));
                    }
                }, true, java.nio.charset.StandardCharsets.UTF_8);
            }
            static void install() {
                System.setOut(wrap(System.out));
                System.setErr(wrap(System.err));
            }
        }
        """;

    // Reassemble complete ASCII records across arbitrary JShell transport boundaries.
    private static PrintStream stream(String name) {
        return new PrintStream(new OutputStream() {
            private final StringBuilder line = new StringBuilder();
            public void write(int value) {
                if (value == '\n') {
                    synchronized (StemmaKernel.class) {
                        System.out.println(name + "\t" + line);
                    }
                    line.setLength(0);
                } else if (value != '\r') line.append((char) value);
            }
        }, true, UTF_8);
    }

    private static void internal(String code) {
        for (SnippetEvent event : shell.eval(code)) {
            if (event.status() == Snippet.Status.REJECTED || event.exception() != null)
                throw new IllegalStateException("JShell output capture failed", event.exception());
        }
    }

    private static class CellInput extends InputStream {
        private ByteArrayInputStream line = new ByteArrayInputStream(new byte[0]);
        public int read() throws IOException {
            if (line.available() == 0) {
                waitingForInput = true;
                try {
                    send("input", id);
                    byte[] answer = replies.take();
                    if (answer.length == 0) throw new InterruptedIOException("Input cancelled");
                    line = new ByteArrayInputStream(answer);
                } catch (InterruptedException e) {
                    throw new InterruptedIOException("Input cancelled");
                } finally {
                    waitingForInput = false;
                }
            }
            return line.read();
        }
        public int read(byte[] b, int offset, int length) throws IOException {
            if (length == 0) return 0;
            int first = read();
            if (first < 0) return -1;
            b[offset] = (byte) first;
            return 1 + Math.max(0, line.read(b, offset + 1, length - 1));
        }
        public int available() { return line.available(); }
    }

    private static void start() {
        try {
            JShell previous = shell;
            shell = null;
            if (previous != null) previous.close();
            count = 0;
            replies.clear();
            shell = JShell.builder().in(new CellInput()).out(stream("stdout")).err(stream("stderr"))
                    .remoteVMOptions("-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8").build();
            shell.onShutdown(closed -> {
                if (closed != shell) return;
                send("status", "dead");
                System.exit(0);
            });
            internal(CHANNELS);
            internal("$StemmaChannels.install();");
            String cp = System.getenv("STEMMA_JAVA_CLASSPATH");
            if (cp != null && !cp.isBlank()) shell.addToClasspath(cp);
            for (String pkg : List.of("io", "math", "net", "nio.file", "util", "util.concurrent", "util.function", "util.prefs", "util.regex", "util.stream"))
                shell.eval("import java." + pkg + ".*;");
            send("started", System.getProperty("java.home"));
            send("status", "idle");
        } catch (Throwable e) {
            send("fail", e.toString());
            System.exit(1);
        }
    }

    private static boolean evaluate(String code, int epoch) {
        while (!code.isBlank() && epoch == generation.get()) {
            var part = shell.sourceCodeAnalysis().analyzeCompletion(code);
            if (part.completeness() == SourceCodeAnalysis.Completeness.EMPTY) break;
            if (part.source() == null || code.equals(part.remaining()))
                throw new IllegalArgumentException("Incomplete Java snippet\n" + code);
            code = part.remaining();
            for (var event : shell.eval(part.source())) {
                if (epoch != generation.get() || event.causeSnippet() != null) continue;
                Snippet snippet = event.snippet();
                if (event.status() == Snippet.Status.REJECTED) {
                    StringBuilder message = new StringBuilder();
                    shell.diagnostics(snippet).forEach(d -> message.append(d.getMessage(Locale.getDefault())).append('\n'));
                    throw new IllegalArgumentException(message + snippet.source().strip());
                }
                if (event.exception() != null) {
                    var e = event.exception();
                    String type = e instanceof EvalException ex ? ex.getExceptionClassName() : e.getClass().getSimpleName();
                    StringBuilder trace = new StringBuilder(Objects.toString(e.getMessage(), ""));
                    for (var frame : e.getStackTrace()) trace.append("\n    at ").append(frame);
                    send("error", id, type, trace.toString());
                    return false;
                }
                if (event.value() != null && snippet.subKind().hasValue())
                    send("result", id, Integer.toString(count), event.value());
            }
        }
        return true;
    }

    private static void execute(String cell, String code, int epoch) {
        if (epoch != generation.get()) {
            send("aborted", cell);
            return;
        }
        id = cell;
        long started = System.nanoTime();
        send("status", "busy");
        send("count", id, Integer.toString(++count));
        boolean success = false;
        try {
            String owner = Base64.getEncoder().encodeToString(cell.getBytes(UTF_8));
            internal("$StemmaChannels.cell.set(\"" + owner + "\");");
            success = evaluate(code, epoch);
        } catch (Throwable e) {
            if (epoch == generation.get()) send("error", id, e instanceof IllegalArgumentException ? "CompilationError" :
                    e.getClass().getSimpleName(), Objects.toString(e.getMessage(), ""));
        } finally {
            if (epoch != generation.get()) send("error", id, "InterruptedException", "");
            // A failed cell cancels pending work from Run All, not the next manual run.
            if (!success) generation.compareAndSet(epoch, epoch + 1);
            send("done", id, Double.toString((System.nanoTime() - started) / 1_000_000.0));
            id = "";
            send("status", "idle");
        }
    }

    public static void main(String[] args) throws IOException {
        worker.submit(StemmaKernel::start);
        BufferedReader reader = new BufferedReader(new InputStreamReader(System.in, UTF_8));
        for (String line; (line = reader.readLine()) != null;) {
            String[] fields = line.split("\t", -1);
            if ("shutdown".equals(fields[0])) break;
            if ("execute".equals(fields[0])) {
                int epoch = generation.get();
                worker.submit(() -> execute(decode(fields[1]), decode(fields[2]), epoch));
            } else if ("input".equals(fields[0])) {
                replies.offer((decode(fields[2]) + "\n").getBytes(UTF_8));
            } else if ("interrupt".equals(fields[0]) || "restart".equals(fields[0])) {
                generation.incrementAndGet();
                String active = id;
                if (!active.isEmpty()) {
                    // A JDI stop during an outstanding read can kill the remote VM.
                    // Cancel the read first and let the snippet unwind normally.
                    if (waitingForInput) {
                        replies.offer(new byte[0]);
                        for (int i = 0; active.equals(id) && i < 25; i++) {
                            try { Thread.sleep(20); } catch (InterruptedException e) { break; }
                        }
                    }
                    // stop() is a no-op while javac is still preparing a snippet.
                    // Retry until evaluation ends, but never stop the following cell.
                    for (int attempt = 0; active.equals(id) && attempt < 150; attempt++) {
                        shell.stop();
                        try { Thread.sleep(40); } catch (InterruptedException e) { break; }
                    }
                    replies.clear();
                }
                if ("restart".equals(fields[0])) {
                    send("status", "restarting");
                    worker.submit(StemmaKernel::start);
                }
            }
        }
        worker.shutdownNow();
        JShell previous = shell;
        shell = null;
        if (previous != null) previous.close();
        System.exit(0);
    }
}
