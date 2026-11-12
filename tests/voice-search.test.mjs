import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// A minimal hook host lets us drive browser events without a real microphone.
const hostSource = `
let cells = [], index = 0, effects = [];
export function reset() { cells = []; effects = []; }
export function begin() { index = 0; }
export function flush() { const pending = effects; effects = []; pending.forEach(run => run()); }
export function unmount() { cells.forEach(cell => cell?.cleanup?.()); }
export function useState(initial) {
  const slot = index++;
  if (!(slot in cells)) cells[slot] = { value: typeof initial === 'function' ? initial() : initial };
  return [cells[slot].value, value => { cells[slot].value = typeof value === 'function' ? value(cells[slot].value) : value; }];
}
export function useRef(value) {
  const slot = index++;
  if (!(slot in cells)) cells[slot] = { current: value };
  return cells[slot];
}
export function useCallback(callback, deps) {
  const slot = index++;
  if (!cells[slot] || deps.some((dep, i) => dep !== cells[slot].deps[i])) cells[slot] = { callback, deps };
  return cells[slot].callback;
}
export function useEffect(effect, deps) {
  const slot = index++;
  if (!cells[slot] || deps.some((dep, i) => dep !== cells[slot].deps[i])) {
    const previous = cells[slot];
    effects.push(() => { previous?.cleanup?.(); cells[slot] = { deps, cleanup: effect() }; });
  }
}`;
const url = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const hostUrl = url(hostSource);
const host = await import(hostUrl);
const source = ts
  .transpileModule(
    await readFile(
      new URL("../src/hooks/use-voice-search.ts", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2023,
      },
    },
  )
  .outputText.replace(/from ['"]react['"]/, `from '${hostUrl}'`);
const { useVoiceSearch } = await import(url(source));

function setup(supported = true) {
  host.reset();
  const events = [],
    transcripts = [],
    previews = [],
    storage = new Map();
  let recognition;
  class Recognition {
    constructor() {
      recognition = this;
    }
    start() {
      events.push("listen");
    }
    abort() {
      events.push("abort");
    }
    stop() {
      events.push("stop");
    }
  }
  globalThis.window = {
    ...(supported ? { webkitSpeechRecognition: Recognition } : {}),
    SpeechSynthesisUtterance: class {},
    speechSynthesis: {
      cancel: () => events.push("cancel speech"),
      speak: (utterance) => events.push(utterance.text),
    },
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  const render = () => {
    host.begin();
    const value = useVoiceSearch(
      (text) => {
        transcripts.push(text);
        return "One match found.";
      },
      (text) => previews.push(text),
    );
    host.flush();
    return value;
  };
  return {
    render,
    events,
    transcripts,
    previews,
    storage,
    recognition: () => recognition,
  };
}

test("browser end automatically searches and reads results exactly once", () => {
  const env = setup();
  try {
    env.render().start();
    assert.deepEqual(env.events.slice(0, 2), ["cancel speech", "listen"]);
    const recognition = env.recognition();
    assert.equal(recognition.continuous, true);
    assert.equal(recognition.interimResults, true);
    recognition.onresult({ results: [[{ transcript: "Find Acme" }]] });
    assert.deepEqual(env.transcripts, []);
    const end = recognition.onend;
    end();
    end();
    assert.deepEqual(env.transcripts, ["Find Acme"]);
    assert.equal(env.events.at(-1), "One match found.");
    assert.equal(
      env.events.filter((event) => event === "listen").length,
      1,
      "no automatic microphone restart during playback",
    );
    assert.equal(env.render().listening, false);
  } finally {
    host.unmount();
  }
});

test("a pause submits automatically, resetting when more interim text arrives", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    const recognition = env.recognition();
    recognition.onresult({ results: [[{ transcript: "18 gauge" }]] });
    t.mock.timers.tick(1_999);
    assert.ok(!env.events.includes("stop"));
    recognition.onresult({
      results: [
        [{ transcript: "eighteen gauge" }],
        [{ transcript: "two conductors FT6 yellow" }],
      ],
    });
    assert.equal(
      env.render().transcript,
      "eighteen gauge two conductors FT6 yellow",
    );
    t.mock.timers.tick(1_999);
    assert.ok(!env.events.includes("stop"));
    t.mock.timers.tick(1);
    assert.equal(env.events.filter((event) => event === "stop").length, 1);
    assert.equal(env.render().finishing, true);
    assert.deepEqual(env.transcripts, []);
    recognition.onresult({
      results: [[{ transcript: "18 gauge two conductors FT6 yellow" }]],
    });
    recognition.onend();
    assert.deepEqual(env.transcripts, ["18 gauge two conductors FT6 yellow"]);
    assert.equal(env.events.at(-1), "One match found.");
    t.mock.timers.tick(30_000);
    assert.equal(env.transcripts.length, 1);
  } finally {
    host.unmount();
  }
});

test("new speech cancels the pending pause timer until more text arrives", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    const recognition = env.recognition();
    recognition.onresult({ results: [[{ transcript: "18 gauge" }]] });
    t.mock.timers.tick(1_000);
    recognition.onspeechstart();
    t.mock.timers.tick(2_000);
    assert.ok(!env.events.includes("stop"));
    recognition.onresult({
      results: [[{ transcript: "18 gauge FT6 yellow" }]],
    });
    t.mock.timers.tick(2_000);
    assert.ok(env.events.includes("stop"));
    recognition.onend();
    assert.deepEqual(env.transcripts, ["18 gauge FT6 yellow"]);
  } finally {
    host.unmount();
  }
});

test("muting while listening prevents automatic playback and stores the preference", () => {
  const env = setup();
  try {
    env.render().start();
    env.render().toggleReadAloud();
    env.recognition().onresult({ results: [[{ transcript: "copper" }]] });
    env.recognition().onend();
    assert.deepEqual(env.transcripts, ["copper"]);
    assert.ok(!env.events.includes("One match found."));
    assert.equal(env.storage.get("voice-search-read-aloud"), "false");
  } finally {
    host.unmount();
  }
});

test("permission failures do not search or speak", () => {
  const env = setup();
  try {
    env.render().start();
    env.recognition().onerror({ error: "not-allowed" });
    assert.equal(env.recognition().onend, null);
    assert.equal(env.render().listening, false);
    assert.match(env.render().message, /Microphone access was denied/);
    assert.deepEqual(env.transcripts, []);
  } finally {
    host.unmount();
  }
});

test("unsupported browsers can still speak typed results", () => {
  const env = setup(false);
  try {
    const value = env.render();
    assert.equal(value.supported, false);
    value.start();
    assert.ok(!env.events.includes("listen"));
    value.speak("Typed result.");
    assert.equal(env.events.at(-1), "Typed result.");
  } finally {
    host.unmount();
  }
});

test("cancel and replacement sessions block stale events and automatic submission", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    const first = env.recognition();
    first.onresult({ results: [[{ transcript: "old query" }]] });
    const staleResult = first.onresult;
    const staleEnd = first.onend;
    t.mock.timers.tick(2_000);
    env.render().cancel();
    env.render().start();
    staleResult({ results: [[{ transcript: "stale query" }]] });
    staleEnd();
    t.mock.timers.tick(3_000);
    assert.deepEqual(env.transcripts, []);
    const next = env.recognition();
    next.onresult({ results: [[{ transcript: "new query" }]] });
    next.onend();
    assert.deepEqual(env.transcripts, ["new query"]);
  } finally {
    host.unmount();
  }
});

test("network errors preserve captured text without automatically submitting it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    env
      .recognition()
      .onresult({ results: [[{ transcript: "18 gauge yellow" }]] });
    env.recognition().onerror({ error: "network" });
    t.mock.timers.tick(30_000);
    assert.equal(env.render().transcript, "18 gauge yellow");
    assert.match(env.render().message, /could not connect/);
    assert.deepEqual(env.transcripts, []);
  } finally {
    host.unmount();
  }
});

test("automatic submission recovers when the browser never sends onend", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    const recognition = env.recognition();
    recognition.onresult({
      results: [[{ transcript: "18 gauge FT6 yellow" }]],
    });
    const staleEnd = recognition.onend;
    t.mock.timers.tick(2_000);
    t.mock.timers.tick(2_000);
    assert.deepEqual(env.transcripts, ["18 gauge FT6 yellow"]);
    assert.ok(env.events.includes("abort"));
    assert.equal(env.render().finishing, false);
    staleEnd();
    assert.equal(env.transcripts.length, 1);
  } finally {
    host.unmount();
  }
});

test("recording limit submits captured speech even if interim results keep arriving", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    const recognition = env.recognition();
    for (let second = 0; second < 30; second++) {
      recognition.onresult({ results: [[{ transcript: "eighteen gauge" }]] });
      t.mock.timers.tick(1_000);
    }
    assert.equal(env.render().finishing, true);
    recognition.onend();
    assert.deepEqual(env.transcripts, ["eighteen gauge"]);
  } finally {
    host.unmount();
  }
});

test("silence with no transcript times out without searching", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  try {
    env.render().start();
    t.mock.timers.tick(30_000);
    env.recognition().onend();
    assert.deepEqual(env.transcripts, []);
    assert.match(env.render().message, /No speech recognized/);
  } finally {
    host.unmount();
  }
});

test("unmount cancels pause timers and blocks queued microphone events", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = setup();
  env.render().start();
  const recognition = env.recognition();
  recognition.onresult({ results: [[{ transcript: "old speech" }]] });
  const result = recognition.onresult;
  const end = recognition.onend;
  host.unmount();
  t.mock.timers.tick(30_000);
  result({ results: [[{ transcript: "late speech" }]] });
  end();
  assert.deepEqual(env.transcripts, []);
  assert.equal(env.previews.at(-1), "old speech");
  assert.equal(recognition.onend, null);
  assert.equal(recognition.onspeechstart, null);
  assert.ok(env.events.includes("abort"));
});
