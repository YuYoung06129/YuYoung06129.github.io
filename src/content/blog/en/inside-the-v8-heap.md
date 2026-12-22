---
title: 'Inside the V8 Heap'
description: 'Add two properties to one JavaScript object and follow the changes to its Map, properties, and elements in DebugPrint.'
publishDate: 2026-12-08
readingMinutes: 60
tags: [javascript, v8, security]
language: English
draft: false
comment: false
---

I started with `const o = { name: 'Kim', age: 20 }`, added `city`, and then assigned `o[0] = 7`. In JavaScript, these are all values on the same object. `%DebugPrint` shows that V8 puts them in different places: `name` and `age` stay in the object body, `city` goes into `properties`, and integer index 0 goes into `elements`.

By *object body*, I mean fields allocated as part of the `JSObject` itself. `properties` and `elements` are reference fields in that body that point to storage outside it.

I wanted to know which lines to follow when a V8 1-day analysis mentions a `Map` or `elements`. I printed the same small object three times and compared the addresses that changed. This also puts the Map from [What is V8?](/blog/what-is-v8/) and the pointer discussion in [What is V8 Sandbox?](/blog/what-is-v8-sandbox/) next to an actual object.

## 0. The Build Used Here

I ran the examples on Node.js 22.22.3 (V8 12.4.254.21-node.56). `%DebugPrint` requires `--allow-natives-syntax`. To inspect a particular V8 revision, you can also build its developer shell, [`d8`](https://v8.dev/docs/d8).

~~~sh
nvm install 22.22.3
nvm use 22.22.3
node --version
node -p "process.versions.v8"
node -p "process.config.variables.v8_enable_pointer_compression"
node -p "process.config.variables.v8_enable_sandbox"
~~~

The last two commands each returned `0` on this Node build: Pointer Compression and the V8 Sandbox are disabled. Addresses beginning with `0x` are written in hexadecimal. The `S0`, `S1`, and `S2` addresses below came from **one process** running the same statements; another run will print different addresses. To repeat the experiment, append the JavaScript blocks below to one `heap.js` file in order.

## 1. Right After Creating the Object

I started with a name and an age.

~~~js
const o = { name: 'Kim', age: 20 };
console.log('S0: initial');
%DebugPrint(o);
~~~

~~~sh
node --allow-natives-syntax heap.js
~~~

Here are the object fields and property locations from the longer output:

~~~text
S0: initial
DebugPrint: 0x3af0b732a411: [JS_OBJECT_TYPE]
 - map: 0x20668d5e6491 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x0c1b641c0c31 <FixedArray[0]> [HOLEY_ELEMENTS]
 - properties: 0x0c1b641c0c31 <FixedArray[0]>
 - All own properties (excluding elements): {
    #name: ... <String[3]: #Kim> (... data field 0), location: in-object
    #age: 20 (... data field 1), location: in-object
 }
0x20668d5e6491: [Map] in OldSpace
 - instance size: 40
 - inobject properties: 2
 - instance descriptors (own) #2: ... <DescriptorArray[2]>
~~~

`[JS_OBJECT_TYPE]` says that `o` is a V8 `JSObject`. The `map` line points to V8's internal description of the object's shape; this is unrelated to JavaScript's `new Map()`. `name` and `age` are `data field 0` and `data field 1`, and both lines end with `location: in-object`. The `name` field holds a reference to the `Kim` string, while `age` holds the integer 20.[^3]

`properties` and `elements` have the same address here. Both point to the empty `FixedArray[0]` at `0x0c1b641c0c31`. We have added neither an out-of-object named property nor an integer-indexed property. `HOLEY_ELEMENTS` is the element kind recorded in the Map. The elements storage is still empty, so that label alone does not mean this object already has a missing index.

![The initial JSObject, its Map and in-object fields, and the empty properties and elements storage](/images/en/inside-the-v8-heap/jsobject-fields.svg)

The 40 in `Map[40]` is the size of a `JSObject` using this Map in this build. It matches `instance size: 40`: 40 bytes. It is not the size of the Map object itself. `DescriptorArray[2]` records information such as the names of `name` and `age` and where their values are located. It does not store the `Kim` value or the number 20.[^3]

The field declarations in Node 22's `deps/v8/src/objects/js-objects.tq` make the two storage paths visible.[^4]

~~~cpp
extern class JSReceiver extends HeapObject {
  properties_or_hash: SwissNameDictionary|FixedArrayBase|PropertyArray|Smi;
}
extern class JSObject extends JSReceiver {
  // ...
  elements: FixedArrayBase;
}
~~~

The `properties` line in `%DebugPrint` corresponds to `properties_or_hash`, and the `elements` line to `JSObject.elements`. `properties_or_hash` is not always a `PropertyArray`; at `S0` it points to an empty `FixedArray[0]`. The Map reference is a field of the base heap object.[^5]

## 2. Adding city

Next I added `city` to the same object. `name` and `age` already occupy its two in-object fields. `S1` shows where the new value went.

~~~js
o.city = 'Seoul';
console.log('S1: city added');
%DebugPrint(o);
~~~

~~~text
S1: city added
DebugPrint: 0x3af0b732a411: [JS_OBJECT_TYPE]
 - map: 0x35ec5295de39 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x0c1b641c0c31 <FixedArray[0]> [HOLEY_ELEMENTS]
 - properties: 0x17ee387674f9 <PropertyArray[3]>
 - All own properties (excluding elements): {
    #name: ... location: in-object
    #age: 20 ... location: in-object
    #city: ... <String[5]: #Seoul> (... data field 2),
           location: properties[0]
 }
0x35ec5295de39: [Map] in OldSpace
 - unused property fields: 2
 - back pointer: 0x20668d5e6491 <Map[40](HOLEY_ELEMENTS)>
 - instance descriptors (own) #3: ... <DescriptorArray[3]>
~~~

`o` is still at `0x3af0b732a411`. Its Map changed from `0x20668d5e6491` to `0x35ec5295de39`, and the new Map's `back pointer` points to the old one. Adding `city` changed the object's property layout.[^3]

`properties` changed too, from the empty `FixedArray[0]` to a `PropertyArray[3]`. The `city` line places the `Seoul` value at `properties[0]`. `name` and `age` remain `in-object`, and the `elements` address has not changed.

It is easy to mistake `data field 2` for `properties[2]`. The former numbers the third data field, after `name` (0) and `age` (1). The actual value is in the **first slot** of the external `PropertyArray`: `properties[0]`. The 3 in `PropertyArray[3]` counts allocated slots, with `unused property fields: 2` accounting for the two unused slots. The 3 in `DescriptorArray[3]` counts property descriptors. The two numbers happen to match, but count different things.

## 3. Adding an Integer Index

I then assigned `o[0] = 7` and printed the same object once more.

~~~js
o[0] = 7;
console.log('S2: index 0 added');
%DebugPrint(o);
~~~

~~~text
S2: index 0 added
DebugPrint: 0x3af0b732a411: [JS_OBJECT_TYPE]
 - map: 0x35ec5295de39 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x17ee387677e9 <FixedArray[17]> [HOLEY_ELEMENTS]
 - properties: 0x17ee387674f9 <PropertyArray[3]>
 - All own properties (excluding elements): {
    #name: ... location: in-object
    #age: 20 ... location: in-object
    #city: ... location: properties[0]
 }
 - elements: 0x17ee387677e9 <FixedArray[17]> {
           0: 7
        1-16: <the_hole_value>
 }
~~~

The Map and `properties` addresses are the same as in `S1`. `elements` is the field that changed: it now points to a `FixedArray[17]` with 7 in slot 0. In this example, V8 stores the integer-indexed property separately from the named properties in `PropertyArray`.[^3] In JavaScript, `o[0]` and `o['0']` read the same property.

`FixedArray[17]` describes the 17 slots V8 allocated for element storage in this run. Slots 1 through 16 show `the_hole_value`, an internal marker for unfilled slots. `o` did not become a JavaScript array of length 17. Appending this code to `heap.js` makes the difference visible:

~~~js
console.log(o[0]);              // 7
console.log(o['0']);            // 7
console.log(o[1]);              // undefined
console.log(1 in o);            // false
console.log(o.length);          // undefined
console.log(Array.isArray(o));  // false
~~~

Reading `o[1]` gives `undefined`, but `1 in o` is `false`. There is no property at index 1, even one whose value is `undefined`. The 17 slots belong to V8's storage; they are not a JavaScript `length`.

![The final object stores the city value and integer index 0 in different places](/images/en/inside-the-v8-heap/properties-elements.svg)

Across the three prints, adding `city` changed the Map and `properties`. Adding index 0 changed `elements` in this run. That does not mean every indexed assignment leaves the Map alone: a change in elements kind can change the Map too. Here it remained `HOLEY_ELEMENTS`.

In the next diagram, M0 names the `S0` Map (`0x20668d5e6491`); M1 names the `S1` and `S2` Map (`0x35ec5295de39`).

![How the Map, properties, and elements change from S0 to S2](/images/en/inside-the-v8-heap/state-changes.svg)

### Run All Three Prints

Here is the complete `heap.js` for reproducing the three `%DebugPrint` snapshots:

~~~js
const o = { name: 'Kim', age: 20 };
console.log('S0: initial');
%DebugPrint(o);

o.city = 'Seoul';
console.log('S1: city added');
%DebugPrint(o);

o[0] = 7;
console.log('S2: index 0 added');
%DebugPrint(o);
~~~

## 4. 20 Is a Smi; 1.5 Is a HeapNumber

At `S0`, `#age: 20` has no separate number-object address next to it. `#name`, by contrast, refers to a string object. I printed 20 and 1.5 separately to see how V8 represents the numbers.

~~~js
console.log(typeof 20);   // 'number'
console.log(typeof 1.5);  // 'number'
~~~

JavaScript calls both values `number`. `%DebugPrint` shows different internal forms:

~~~sh
node --allow-natives-syntax -e "%DebugPrint(20); %DebugPrint(1.5)"
~~~

~~~text
DebugPrint: Smi: 0x14 (20)

DebugPrint: 0x29f34ad23019: [HeapNumber] in OldSpace
 - value: 1.5
~~~

`20` appears as a `Smi`, V8's small-integer representation. It can put the integer directly in a Tagged value without allocating a separate number object. In this output, `1.5` is a `HeapNumber` object with `value: 1.5`. The tag distinguishes a small integer from a heap-object reference.[^1]

The `0x14` in `Smi: 0x14 (20)` is the integer 20 written in hexadecimal. It is not a dump of the raw bits in a Tagged slot. The `HeapNumber` address will change on another run. V8 does not always put `1.5` in a `HeapNumber`; some storage locations hold it as an untagged `Double`.[^2]

![The Smi and HeapNumber representations shown by DebugPrint](/images/en/inside-the-v8-heap/tagged-values.svg)

## 5. Addresses and Pointer Compression

Now look at the first address in `S0`: `0x3af0b732a411`. A normal heap-object reference has tag value 1, so the object's starting address in this build is `0x3af0b732a410`. V8's `HeapObject::address()` likewise subtracts `kHeapObjectTag` from the reference.[^5] That one-unit difference matters when matching `%DebugPrint` against a memory dump.

Those addresses came from a Node build with Pointer Compression **disabled**. To see the encoding when it is enabled, we need a separate, hypothetical example. Heap-object references share a base for a 4GB address range. If the base were 1000 and an object were 35 units away, its address would be 1035. Instead of repeating the whole base in each reference, a supported compression configuration can store a 32-bit offset and tag.[^1]

Let the hypothetical base be `B = 0x0000_1000_0000_0000`. If the object starts at `B + 0x1234`, its normal Tagged reference is `B + 0x1235`. The stored compressed value is `0x0000_1235`. Combining it with the base restores the Tagged reference. None of these numbers were measured in the Node run above.[^1]

![A hypothetical compressed Tagged reference and its base address](/images/en/inside-the-v8-heap/compressed-reference.svg)

In the same compressed configuration, `Smi` 20 can be stored as `0x0000_0028`: 20 shifted left by one bit. That differs from the earlier `DebugPrint: Smi: 0x14 (20)` because `%DebugPrint` displays the integer 20 in hexadecimal, not the raw compressed Tagged bits.[^1]

A 64-bit-looking address in `%DebugPrint` does not tell us whether the stored field occupies four or eight bytes. Check the target build's Pointer Compression setting and field definition together.[^1] The Sandboxed Pointer in [What is V8 Sandbox?](/blog/what-is-v8-sandbox/) addresses a wider range inside the V8 Sandbox and serves a different purpose.

## References

[^1]: <https://v8.dev/blog/pointer-compression>
[^2]: <https://v8.dev/blog/mutable-heap-number>
[^3]: <https://v8.dev/blog/fast-properties>
[^4]: <https://github.com/nodejs/node/blob/v22.22.3/deps/v8/src/objects/js-objects.tq>
[^5]: <https://github.com/nodejs/node/blob/v22.22.3/deps/v8/src/objects/heap-object.h>
