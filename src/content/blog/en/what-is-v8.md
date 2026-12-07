---
title: 'What is V8?'
description: 'How V8 turns JavaScript into Bytecode and machine code, represents objects and arrays, and manages memory.'
publishDate: 2026-12-02
readingMinutes: 15
tags: [javascript, v8, security]
language: English
comment: false
---

`add(10, 20)` is one line of JavaScript. Inside V8, the source is parsed and turned into Bytecode. As the function runs, V8 may use what it has learned to compile it again. The way it stores objects and arrays matters along the way. Let's follow a few small examples to see how V8 runs code and manages memory.

## 1. V8 & Host Environments

First, what does V8 actually do? V8 is Google's JavaScript and WebAssembly engine. It turns JavaScript source into executable code and manages the memory used by objects created during execution. Chrome and Node.js each embed V8 in their own programs.

![Host APIs and V8 in a Chrome Renderer Process and a Node.js process](/images/en/what-is-v8/runtime.svg)

Chrome separates work across processes. Its Browser Process handles things such as the address bar and tab UI, while a Renderer Process handles web page content. Inside a Renderer Process, Blink works with the DOM and layout, and V8 runs JavaScript. Put simply, the Renderer is where the page runs; V8 is the JavaScript engine inside it.

Node.js runs V8 in its own process and supplies file and network APIs. That is why code can call `document.querySelector()` in Chrome and use `process` in Node.js: those capabilities come from the surrounding environment.

## 2. Ignition & Bytecode

Let's start with a small `add` function.

~~~js
function add(a, b) {
  return a + b;
}

add(10, 20); // 30
~~~

V8 splits the source into tokens, and its Parser builds an abstract syntax tree (AST). Fully compiling every function up front would cost startup time and memory, so some functions are checked only as much as necessary and parsed completely when they are called.[^1]

For a function that will run, V8 generates Bytecode from the AST. Bytecode is not machine code that the CPU executes directly; it is V8's own set of instructions. Ignition reads and executes those instructions. For now, the useful path to remember is `source → AST → Bytecode → Ignition`.[^2]

![The add function moving from source code to Bytecode and execution](/images/en/what-is-v8/execution.svg)

You can inspect the Bytecode through Node.js. The full output is long, so this command filters it to `add`.

~~~sh
node --print-bytecode --print-bytecode-filter=add -e "function add(a,b){return a+b}; add(10,20)"
~~~

Remove the addresses and metadata, and three instructions remain.

~~~text
Bytecode length: 6
0 : Ldar a1
2 : Add a0, [0]
5 : Return
~~~


Read them one at a time. `a0` and `a1` refer to the function's arguments. `Ldar a1` loads a value into the accumulator, a temporary place for the value being worked on. `Add a0, [0]` adds the other argument, and `Return` returns the result.

The `[0]` after `Add` is not element zero of an array. It identifies the Type Feedback slot for that operation. V8 creates a Feedback Vector when needed and records the kinds of values it has observed at operations such as `+` or property access. An optimizing compiler can use that information later.[^2] Instruction names and output formatting can differ between V8 versions.

![Accumulator value changes across the three Bytecode instructions for add(10, 20)](/images/en/what-is-v8/bytecode-accumulator.svg)

Seeing one `Add` instruction also does not mean every addition becomes the same single machine instruction. Adding numbers, joining strings, and handling an object operand can take different paths.

## 3. JIT Optimization & Deoptimization

Now give `add` different inputs. The same `+` operator does different work.

~~~js
add(10, 20);     // 30
add('10', '20'); // '1020'
~~~

V8 balances execution speed against the time spent compiling. Sparkplug quickly turns Bytecode into machine code, without the optimization based on Type Feedback that the later tiers perform.[^2] Maglev and TurboFan use information gathered during execution to optimize frequently used paths.[^2]

| Tier | What it does |
| --- | --- |
| Ignition | Interprets Bytecode |
| Sparkplug | Quickly compiles Bytecode to machine code |
| Maglev | Optimizes relatively quickly using Type Feedback |
| TurboFan | Spends more time compiling for deeper optimization |

This is not a fixed sequence that every function must complete. A short-lived function may stay with Ignition or Sparkplug. A function that runs repeatedly may move to a higher optimization tier. The choice depends on the execution context.

To see one optimization decision, run `add` repeatedly with numeric arguments and enable `--trace-opt`.

~~~sh
node --trace-opt -e "function add(a,b){return a+b}; for(let i=0;i<100000;i++) add(i,1)"
~~~

With Node.js 22.22.3 (V8 12.4), the following lines appear for `add`. Addresses and timings have been omitted.

~~~text
[marking ... <JSFunction add ...> for optimization to TURBOFAN, reason: hot and stable]
[compiling method ... <JSFunction add ...> (target TURBOFAN)]
[completed compiling ... <JSFunction add ...> (target TURBOFAN)]
~~~

`hot and stable` says that repeated execution made `add` a candidate for optimization. TurboFan was selected in this run. The number of calls needed to trigger optimization and the tier selected can vary with the V8 version and the circumstances of execution.

What happens if an optimized assumption stops holding? Optimized code might assume that a particular operation receives numbers. V8 can check that assumption at runtime or invalidate code that depends on it when the assumption changes. If a runtime check fails, V8 can reconstruct an unoptimized execution state and return to a more general path. That is Deoptimization.[^2] It is a normal change of execution path, not an error message saying the optimization "failed."

![Possible tiers after initial Ignition execution, with optimized code continuing or deoptimizing when an assumption fails](/images/en/what-is-v8/jit-deopt.svg)

The earlier numeric and string calls only show that `+` behaves differently with different inputs. They do not, by themselves, prove that a Deoptimization occurred.

Type Feedback is not a source-code promise that "this function always receives numbers." It records information such as operand types and object Maps observed during earlier executions. Maglev or TurboFan can build a fast path from that information while retaining a way back if the assumption proves wrong.[^2] When reading optimized code, look at what it assumes, whether a runtime check or a dependency protects that assumption, and what happens if it no longer holds.

## 4. Map & Inline Cache

V8's internal `Map` is easy to confuse with JavaScript's `new Map()`. Here, Map means information about an object's shape, including which properties it has and their order. It is also commonly called a Hidden Class.[^3]

~~~js
const a = {};
a.name = 'Kim';
a.age = 20;

const b = {};
b.name = 'Lee';
b.age = 25;

const c = {};
c.age = 30;
c.name = 'Park';
~~~

All three objects end up with `name` and `age`. The order of insertion differs. `a` and `b` may share a Map, while `c` may follow a different transition path.

![The final Maps of a and b versus c after properties are added in different orders](/images/en/what-is-v8/object-shapes.svg)

The diagram compares the property insertion order and the final Map for each path; it leaves out the intermediate Map transitions. Actual Maps also depend on field representations and engine state. Do not assume that making property order uniform will improve performance; check the way the objects are used and measure the result.

V8's experimental internal function `%HaveSameMap` can check whether two objects have the same Map. Append this line to the object-creation code above and run it with `node --allow-natives-syntax map-check.js`.

~~~js
console.log(%HaveSameMap(a, b), %HaveSameMap(a, c));
// true false
~~~

The result is `true false`: `a` and `b` have the same Map, while `c` does not. `%HaveSameMap` is not standard JavaScript. It is an experimental tool for looking at V8 internals.

### Property Storage

A Map is not a table holding every property value. Its DescriptorArray describes named properties, including their names and where their values are stored. The values may sit directly in in-object fields or in a separate properties store. If the object's reserved in-object space is exhausted, the separate store can hold additional values.[^3]

![Metadata path from a JSObject through its Map and DescriptorArray, separate from the property values](/images/en/what-is-v8/property-storage.svg)

For objects with many additions and deletions, V8 may choose a dictionary-style properties store. The property metadata then lives in that dictionary as well. Array-indexed elements are managed separately from named properties, in an elements store.[^3]

### Inline Cache

Maps also matter when code reads a property such as `obj.name`. From an object's Map, V8 can determine where `name` is stored. If a code location keeps receiving similarly shaped objects, it may reuse the observed shape and location instead of looking up the property from scratch each time. This is what an Inline Cache (IC) helps with.

~~~js
function readName(person) {
  return person.name;
}

readName(a);
readName(b);
readName(c);
~~~

![One readName site records a's Map and name access; b may reuse that path, while c needs another](/images/en/what-is-v8/inline-cache.svg)

`readName` reads a property at the same code location three times. For `a` and `b`, which have the same Map, that location can reuse the Map and the position of `name`. `c` has a different Map and needs another path. An IC that has observed one Map is *monomorphic*; one that has observed a few Maps is *polymorphic*. With many Maps, it can become *megamorphic*. These terms describe shapes seen at this property-access location, not the JavaScript value reported by `typeof`.[^4]

## 5. Arrays & ElementsKind

Now consider arrays. An array has a Map too, and that Map records its `ElementsKind` for indexed elements. V8 chooses storage and execution paths based on the kinds of values present and whether there are holes. This array moves toward more general kinds as values are added.[^5]

~~~js
const values = [1, 2, 3]; // small integers: PACKED_SMI_ELEMENTS
values.push(4.5);         // includes a float: PACKED_DOUBLE_ELEMENTS
values.push({ n: 6 });    // includes an object: PACKED_ELEMENTS
values[10] = 7;           // holes in between: HOLEY_ELEMENTS
~~~

![ElementsKind changes as a float, an object, and holes are added to an array](/images/en/what-is-v8/elements-kind.svg)

`SMI` is V8's representation for small integers. Adding a floating-point value transitions this array to `PACKED_DOUBLE_ELEMENTS`, and adding an object transitions it to `PACKED_ELEMENTS`. Removing the object later does not automatically restore the original SMI kind. V8 usually retains the more general element kind it has observed.[^5]

`PACKED` means there are no missing indices between elements; `HOLEY` means there are holes. A hole is different from an element whose value is `undefined`. Reading a hole may also require checking the prototype chain for a property at that index, which is why V8 distinguishes the two cases.[^5]

~~~js
0 in [undefined]; // true: index 0 has a value
0 in Array(1);    // false: index 0 is a hole
~~~

Optimized array access may use a path that assumes a dense array of numbers. An object or a hole changes what that path has to handle. For a very sparse array, V8 may choose a dictionary-style elements store rather than allocating storage all the way up to the largest index.[^3]

Map and ElementsKind both help V8 decide **which internal representation a JavaScript access should use**. The comments in the example illustrate the idea; check the actual ElementsKind for a particular V8 version and array construction pattern.

## 6. Object References & GC

Let's look at memory for a moment. Does assigning `null` to a variable make the object it pointed to disappear immediately?

~~~js
let profile = { name: 'Kim' };
profile = null;
~~~

The reference through `profile` is gone. The object may still be accessible if something else points to it. V8's Garbage Collector (GC) starts from roots such as the execution stack and the global object, then follows references to find reachable objects. Memory occupied by unreachable objects can be reclaimed later. Assigning `null` does not reclaim it on the spot.[^6]

![A reference from profile to an object before and after assigning null](/images/en/what-is-v8/gc-reachability.svg)

Now keep one more reference to the same object.

~~~js
const saved = [];
let profile = { name: 'Kim' };
saved.push(profile);
profile = null;

console.log(saved[0].name); // 'Kim'
~~~

Because `saved[0]` remains, the object is still accessible after `profile` becomes `null`.

### Young & Old Generations

V8 divides its heap into a Young Generation and an Old Generation. New objects are usually allocated in the young generation. Objects that survive collections can later move to the old generation. This lets V8 handle objects that are created and discarded quickly in a smaller area first.[^6]

Minor GC primarily collects the young generation. Major GC considers the whole heap, marking reachable objects and reclaiming the remaining memory. It may also move surviving objects to reduce fragmentation. V8's Orinoco GC performs parts of this work in parallel or concurrently to reduce pauses in JavaScript execution.[^6]

![New objects enter the young generation and may move to the old generation after surviving collections](/images/en/what-is-v8/gc-generations.svg)

## 7. Timers & Event Loops

~~~js
console.log('A');
setTimeout(() => console.log('B'), 0);
console.log('C');

// A, C, B
~~~

V8 executes the JavaScript that calls `setTimeout`. Managing the timer and deciding when its callback runs involves the host's event loop. In Node.js, libuv is part of that story. Even with a delay of zero milliseconds, the callback does not interrupt the synchronous code already running. The output is `A, C, B`.

![Synchronous A and C output, followed by callback B once the host timer is ready](/images/en/what-is-v8/event-loop.svg)

## 8. Type Confusion

Bytecode, Type Feedback, Map, and ElementsKind all help V8 run code efficiently. In security analysis, the question is whether the engine's information still matches the actual value. Optimized machine code may be built around a particular Map and field representation.

### Ordinary Type Changes

~~~js
function readX(obj) {
  return obj.x;
}

const item = { x: 1.5 };
readX(item);       // 1.5
item.x = 'hello';
readX(item);       // 'hello'
~~~

There is no vulnerability in this example. Replacing a number in `x` with a string produces the result JavaScript requires. If V8 had optimized for a numeric value, it would need to update the relevant Map or field information and, when necessary, invalidate the old optimized code or return to a slower path. The exact choice depends on the engine state. This is an ordinary type change the engine has to handle.

### When Field Representations Disagree

Where could the problem begin? Suppose V8 has treated an object's `x` field as a `Double` and generated a numeric load or store path. If the field later holds a different representation, code that relies on the previous one must be told. `Tagged` is V8's internal representation for values such as small integers and heap-object references. The same JavaScript property can hold a `Double` or a `Tagged` value, but the engine reads them differently.

![Correct handling of a field representation change versus stale optimized code](/images/en/what-is-v8/type-confusion.svg)

When a Map check fails, V8 can deoptimize that execution. A change to a Map or field representation can also invalidate code that depends on it. Trouble starts if a check or invalidation is missed and code built for the old representation keeps running. If that code treats a `Tagged` field as a `Double`, it reads the value using the wrong representation. That is Type Confusion.[^7]

## References

[^1]: [V8 Preparser](https://v8.dev/blog/preparser).
[^2]: [V8 Maglev: execution tiers and optimization](https://v8.dev/blog/maglev).
[^3]: [V8 Fast properties: object shapes and storage](https://v8.dev/blog/fast-properties).
[^4]: [V8 Hidden Classes and Inline Caches](https://chromium.googlesource.com/v8/v8/+/refs/heads/main/docs/runtime/hidden-classes-and-ics.md).
[^5]: [V8 Elements kinds](https://v8.dev/blog/elements-kinds).
[^6]: [V8 Orinoco GC](https://v8.dev/blog/trash-talk).
[^7]: [Project Zero analysis of CVE-2020-16009](https://googleprojectzero.github.io/0days-in-the-wild/0day-RCAs/2020/CVE-2020-16009.html).
